import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";

import { ImageError, isPrivateAddress, prepareImage, type ImageDeps } from "@/lib/mcp/image";

let png: Buffer;

beforeAll(async () => {
  png = await sharp({ create: { width: 1920, height: 1080, channels: 3, background: "#7c3aed" } })
    .png()
    .toBuffer();
});

function deps(responses: Record<string, () => Response>, ip = "93.184.216.34"): ImageDeps {
  return {
    lookup: async () => [{ address: ip, family: 4 }],
    fetch: (async (input: RequestInfo | URL) => {
      const key = String(input);
      const make = responses[key];
      if (!make) throw new Error(`unexpected fetch ${key}`);
      return make();
    }) as typeof fetch,
  };
}

describe("prepareImage", () => {
  it("downloads a public URL and re-encodes to WebP ≤1600px", async () => {
    const out = await prepareImage(
      "https://cdn.example.com/a.png",
      deps({ "https://cdn.example.com/a.png": () => new Response(new Uint8Array(png)) }),
    );
    expect(out.contentType).toBe("image/webp");
    expect(out.width).toBe(1600);
    expect(out.bytes.subarray(8, 12).toString("latin1")).toBe("WEBP");
  });

  it("follows redirects", async () => {
    const out = await prepareImage(
      "https://cdn.example.com/r",
      deps({
        "https://cdn.example.com/r": () =>
          new Response(null, { status: 302, headers: { location: "https://cdn.example.com/final.png" } }),
        "https://cdn.example.com/final.png": () => new Response(new Uint8Array(png)),
      }),
    );
    expect(out.ext).toBe("webp");
  });

  it("accepts a base64 data URI", async () => {
    const out = await prepareImage(`data:image/png;base64,${png.toString("base64")}`);
    expect(out.contentType).toBe("image/webp");
  });

  it("accepts a file object with download_url", async () => {
    const out = await prepareImage(
      { download_url: "https://files.example.com/x" },
      deps({ "https://files.example.com/x": () => new Response(new Uint8Array(png)) }),
    );
    expect(out.ext).toBe("webp");
  });

  it("rejects HTML pretending to be an image", async () => {
    await expect(
      prepareImage(
        "https://cdn.example.com/page",
        deps({
          "https://cdn.example.com/page": () =>
            new Response("<html><body>not an image, just a long enough page body</body></html>", {
              headers: { "content-type": "image/png" },
            }),
        }),
      ),
    ).rejects.toThrow(/not a JPEG, PNG/);
  });

  it("rejects private network targets (SSRF)", async () => {
    await expect(prepareImage("http://169.254.169.254/latest/meta-data", deps({}))).rejects.toThrow(/private/);
    await expect(prepareImage("https://internal.example.com/a.png", deps({}, "10.0.0.5"))).rejects.toThrow(/private/);
    await expect(prepareImage("http://localhost/a.png", deps({}))).rejects.toThrow(/private/);
  });

  it("rejects HTTP errors, oversize bodies and local sandbox paths", async () => {
    await expect(
      prepareImage("https://cdn.example.com/404", deps({ "https://cdn.example.com/404": () => new Response("x", { status: 404 }) })),
    ).rejects.toThrow(/HTTP 404/);

    await expect(
      prepareImage(
        "https://cdn.example.com/huge",
        deps({
          "https://cdn.example.com/huge": () =>
            new Response(new Uint8Array(png), { headers: { "content-length": String(50 * 1024 * 1024) } }),
        }),
      ),
    ).rejects.toThrow(/10 MB/);

    await expect(prepareImage("sandbox:/mnt/data/image.png")).rejects.toThrow(/local file path/);
  });

  it("rejects tiny images", async () => {
    const tiny = await sharp({ create: { width: 50, height: 50, channels: 3, background: "#000" } }).png().toBuffer();
    await expect(prepareImage(`data:image/png;base64,${tiny.toString("base64")}`)).rejects.toBeInstanceOf(ImageError);
  });
});

describe("isPrivateAddress", () => {
  it.each(["127.0.0.1", "10.1.2.3", "192.168.1.1", "172.20.0.1", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1"])(
    "%s is private",
    (ip) => expect(isPrivateAddress(ip)).toBe(true),
  );
  it.each(["93.184.216.34", "8.8.8.8", "2606:4700:4700::1111"])("%s is public", (ip) =>
    expect(isPrivateAddress(ip)).toBe(false),
  );
});
