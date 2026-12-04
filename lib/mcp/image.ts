import { lookup as dnsLookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

import sharp, { type OutputInfo } from "sharp";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const IMAGE_TIMEOUT_MS = 15_000; // 15 s
const MAX_REDIRECTS = 3;
const OUTPUT_MAX_WIDTH = 1600;
const MIN_WIDTH = 200;
const MIN_HEIGHT = 100;

/** A problem with the image itself: the agent should make a new image and resend. */
export class ImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageError";
  }
}

export type LookupFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

export type ImageDeps = {
  fetch: typeof fetch;
  lookup: LookupFn;
};

export const defaultImageDeps: ImageDeps = {
  fetch: (input, init) => fetch(input, init),
  lookup: (hostname) => dnsLookup(hostname, { all: true, verbatim: true }),
};

export type PreparedImage = {
  bytes: Buffer;
  contentType: "image/webp";
  ext: "webp";
  width: number;
  height: number;
};

/** What the agent may send as `image`: a URL, base64 / data URI, or a file object with a URL. */
export type ImageInput = unknown;

// --- SSRF guard: only public internet addresses -------------------------------

const PRIVATE_RANGES = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  PRIVATE_RANGES.addSubnet(net, prefix, "ipv4");
}
PRIVATE_RANGES.addAddress("::", "ipv6");
PRIVATE_RANGES.addAddress("::1", "ipv6");
PRIVATE_RANGES.addSubnet("fc00::", 7, "ipv6");
PRIVATE_RANGES.addSubnet("fe80::", 10, "ipv6");
PRIVATE_RANGES.addSubnet("ff00::", 8, "ipv6");

export function isPrivateAddress(address: string): boolean {
  const lower = address.toLowerCase();
  if (lower.startsWith("::ffff:")) {
    const v4 = lower.slice(7);
    if (isIP(v4) === 4) return PRIVATE_RANGES.check(v4, "ipv4");
  }
  const family = isIP(lower);
  if (family === 4) return PRIVATE_RANGES.check(lower, "ipv4");
  if (family === 6) return PRIVATE_RANGES.check(lower, "ipv6");
  return true; // not an IP at all: treat as unsafe
}

async function assertPublicHost(url: URL, lookup: LookupFn): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new ImageError("image URL points to a private host");
  }

  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new ImageError("image URL points to a private network address");
    return;
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(host);
  } catch {
    throw new ImageError(`could not resolve image host "${host}"`);
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new ImageError("image URL points to a private network address");
  }
}

// --- Download -------------------------------------------------------------------

async function readCapped(res: Response): Promise<Buffer> {
  if (!res.body) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IMAGE_BYTES) throw new ImageError("image is larger than 10 MB");
    return buf;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_IMAGE_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new ImageError("image is larger than 10 MB");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

async function download(rawUrl: string, deps: ImageDeps): Promise<Buffer> {
  const signal = AbortSignal.timeout(IMAGE_TIMEOUT_MS);
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ImageError("image URL is not a valid URL");
  }

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new ImageError("image URL must use http or https");
      }
      if (url.username || url.password) throw new ImageError("image URL must not contain credentials");
      if (url.port && url.port !== "80" && url.port !== "443") {
        throw new ImageError("image URL must use the standard port");
      }
      await assertPublicHost(url, deps.lookup);

      const res = await deps.fetch(url, {
        redirect: "manual",
        signal,
        headers: {
          accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
          "user-agent": "RealEstateNewsBot/1.0",
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) throw new ImageError(`image URL redirected (HTTP ${res.status}) without a location`);
        url = new URL(location, url);
        continue;
      }
      if (!res.ok) throw new ImageError(`image URL returned HTTP ${res.status}`);

      const declared = Number(res.headers.get("content-length") ?? "0");
      if (declared > MAX_IMAGE_BYTES) throw new ImageError("image is larger than 10 MB");

      return await readCapped(res);
    }
    throw new ImageError("image URL redirected too many times");
  } catch (error) {
    if (error instanceof ImageError) throw error;
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new ImageError("image download timed out after 15 s");
    }
    throw new ImageError("image download failed");
  }
}

// --- Base64 ---------------------------------------------------------------------

const DATA_URI_PREFIX = /^data:[a-z0-9.+/-]*(?:;[a-z0-9=._-]+)*;base64,/i;
const BASE64_BODY = /^[A-Za-z0-9+/_-]+={0,2}$/;

function looksLikeBase64(value: string): boolean {
  return value.length >= 64 && BASE64_BODY.test(value.replace(/\s+/g, ""));
}

function decodeBase64(value: string): Buffer {
  const body = value.replace(DATA_URI_PREFIX, "").replace(/\s+/g, "");
  if (!BASE64_BODY.test(body)) throw new ImageError("image base64 data is malformed");
  if (Math.floor((body.length * 3) / 4) > MAX_IMAGE_BYTES) {
    throw new ImageError("image is larger than 10 MB");
  }
  return Buffer.from(body, "base64");
}

// --- Sniff + re-encode ----------------------------------------------------------

/** Detect the real file type from magic bytes (never trust headers or extensions). */
export function sniffImageType(bytes: Uint8Array): "jpeg" | "png" | "gif" | "webp" | "avif" | null {
  const ascii = (start: number, end: number) => Buffer.from(bytes.subarray(start, end)).toString("latin1");
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (ascii(0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a") return "gif";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  if (ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) return "avif";
  return null;
}

function sourceFrom(input: ImageInput): string | null {
  if (typeof input === "string") return input.trim() || null;
  if (input && typeof input === "object") {
    const obj = input as Record<string, unknown>;
    const candidate = obj.download_url ?? obj.url ?? obj.image_url;
    return typeof candidate === "string" && candidate.trim() ? candidate.trim() : null;
  }
  return null;
}

/**
 * Turns whatever the agent sent into a validated, re-encoded WebP:
 * public URL (SSRF-guarded, 10 MB, 15 s) or base64 / data URI → magic-byte check → sharp → WebP ≤1600px.
 */
export async function prepareImage(input: ImageInput, deps: ImageDeps = defaultImageDeps): Promise<PreparedImage> {
  const source = sourceFrom(input);
  if (!source) throw new ImageError("image is required");

  let bytes: Buffer;
  if (/^https?:\/\//i.test(source)) {
    bytes = await download(source, deps);
  } else if (DATA_URI_PREFIX.test(source) || looksLikeBase64(source)) {
    bytes = decodeBase64(source);
  } else if (/^(sandbox:|file:|attachment:|\/mnt\/|[a-z]:\\)/i.test(source)) {
    throw new ImageError("image is a local file path the server cannot read. Send a public https URL or base64 data");
  } else {
    throw new ImageError("image must be a public https URL or base64 image data");
  }

  if (bytes.length === 0) throw new ImageError("image is empty");
  if (bytes.length > MAX_IMAGE_BYTES) throw new ImageError("image is larger than 10 MB");
  if (!sniffImageType(bytes)) {
    throw new ImageError("file is not a JPEG, PNG, WebP, GIF or AVIF image");
  }

  let output: { data: Buffer; info: OutputInfo };
  try {
    output = await sharp(bytes, { failOn: "truncated", limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: OUTPUT_MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new ImageError("image could not be decoded (corrupt or unsupported)");
  }

  if (output.info.width < MIN_WIDTH || output.info.height < MIN_HEIGHT) {
    throw new ImageError(`image is too small (${output.info.width}x${output.info.height}, need at least ${MIN_WIDTH}x${MIN_HEIGHT})`);
  }

  return {
    bytes: output.data,
    contentType: "image/webp",
    ext: "webp",
    width: output.info.width,
    height: output.info.height,
  };
}
