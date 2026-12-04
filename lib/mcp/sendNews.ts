import { randomUUID } from "node:crypto";

import { istDate } from "@/lib/date";
import { MAX_STORIES_PER_DAY } from "@/lib/env";
import { StoreError, type NewsStore } from "@/lib/news/store";
import { normalizeRegion, REGION_LABELS, type Region } from "@/lib/regions";

import { ImageError, type PreparedImage } from "./image";
import { normalizeLink } from "./link";

export const TOOL_NAME = "send_realestate_news";

export const TITLE_MAX = 300;
export const SUMMARY_MAX = 5000;
export const CATEGORY_MAX = 40;

/**
 * Receipt codes are a contract with the ChatGPT agent prompt (docs/CHATGPT_AGENT.md).
 * Change both together.
 */
export type ReceiptCode =
  | "saved"
  | "already_saved"
  | "duplicate"
  | "daily_limit_reached"
  | "invalid_input"
  | "image_failed"
  | "server_error";

export type Receipt = {
  saved: boolean;
  code: ReceiptCode;
  message: string;
  record_id: string | null;
  region: Region | null;
  news_date: string;
  saved_today: number | null;
  remaining_today: number | null;
};

export const sendNewsToolDefinition = {
  name: TOOL_NAME,
  title: "Send real estate news story",
  description: [
    "Publish ONE AI-in-real-estate news story to the website tab for its region: Tamil Nadu, India or World.",
    "Send ONLY AI-in-real-estate news: stories about how AI is used to buy, sell, rent, value, finance, design, build or manage property.",
    "Never send data centre stories, office or GCC leasing by AI companies, general AI news, or real estate news without AI.",
    "If there are few real AI-in-real-estate stories for a region, send fewer; never pad with other news.",
    "Work one region at a time (Tamil Nadu, then India, then World). Send the strongest story last: the newest story shows at the top of the tab.",
    "Call once per story (up to 10 stories per region per day; the server accepts at most 10).",
    "A story counts as published ONLY when the reply has saved: true.",
    "Reply codes: saved / already_saved = done; duplicate = skip and pick a different story;",
    "image_failed = make a new image and resend the same story; daily_limit_reached = stop for that region today;",
    "invalid_input = fix the field named in message and resend; server_error = retry the same call once.",
  ].join(" "),
  inputSchema: {
    type: "object",
    properties: {
      region: {
        type: "string",
        description: 'Website tab: "Tamil Nadu", "India" or "World".',
      },
      title: {
        type: "string",
        description: `Headline in plain text (max ${TITLE_MAX} characters).`,
      },
      summary: {
        type: "string",
        description: `Plain-text summary, 3 to 6 sentences: how AI is used and what it changes for buyers, sellers, tenants, developers, brokers or lenders (max ${SUMMARY_MAX} characters).`,
      },
      image: {
        type: "string",
        description:
          "Cover image for the card. Prefer a public https URL. Otherwise send a base64 data URI of a JPEG under 2.5 MB (data:image/jpeg;base64,...). Requests over 4.5 MB in total are rejected before reaching the tool. JPEG, PNG, WebP, GIF or AVIF, at least 200x100 px. Landscape 16:9 looks best.",
      },
      link: {
        type: "string",
        description: "URL of the original news article (http or https).",
      },
      category: {
        type: "string",
        description:
          'Short tag shown on the card, exactly one of: "AI Valuation", "AI Search", "AI Chatbots", "AI Listings", "AI Construction", "AI Property Management", "AI Home Loans", "AI PropTech", "AI Policy".',
      },
    },
    required: ["region", "title", "summary", "image", "link"],
    additionalProperties: false,
  },
  annotations: {
    title: "Send real estate news story",
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
} as const;

export type SendNewsDeps = {
  store: NewsStore;
  prepareImage: (input: unknown) => Promise<PreparedImage>;
  now?: () => Date;
  randomId?: () => string;
  /** Called after a successful insert (cache revalidation). Errors are ignored. */
  onSaved?: (region: Region) => void | Promise<void>;
  maxPerDay?: number;
};

type ValidInput = {
  region: Region;
  title: string;
  summary: string;
  link: string;
  category: string | null;
  image: unknown;
};

function validate(args: unknown): { ok: true; value: ValidInput } | { ok: false; problems: string[] } {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return { ok: false, problems: ["arguments must be an object"] };
  }
  const a = args as Record<string, unknown>;
  const problems: string[] = [];

  const region = normalizeRegion(a.region);
  if (!region) problems.push(`region must be "Tamil Nadu", "India" or "World" (got ${JSON.stringify(a.region ?? null)})`);

  const title = typeof a.title === "string" ? a.title.replace(/\s+/g, " ").trim() : "";
  if (!title) problems.push("title is required");
  else if (title.length > TITLE_MAX) problems.push(`title is ${title.length} characters, max is ${TITLE_MAX}`);

  const summary =
    typeof a.summary === "string"
      ? a.summary.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()
      : "";
  if (!summary) problems.push("summary is required");
  else if (summary.length > SUMMARY_MAX) problems.push(`summary is ${summary.length} characters, max is ${SUMMARY_MAX}`);

  const link = normalizeLink(a.link);
  if (!link) problems.push("link must be a full public http(s) URL of the original article");

  if (a.image === undefined || a.image === null || a.image === "") problems.push("image is required");

  const rawCategory = typeof a.category === "string" ? a.category.replace(/\s+/g, " ").trim() : "";
  const category = rawCategory ? rawCategory.slice(0, CATEGORY_MAX) : null;

  if (problems.length > 0 || !region || !link) return { ok: false, problems };
  return { ok: true, value: { region, title, summary, link, category, image: a.image } };
}

function log(event: Record<string, unknown>) {
  console.info(JSON.stringify({ tool: TOOL_NAME, ...event }));
}

/** The send_realestate_news tool. Never throws: every outcome is a receipt. */
export async function sendRealestateNews(args: unknown, deps: SendNewsDeps): Promise<Receipt> {
  const started = Date.now();
  const maxPerDay = deps.maxPerDay ?? MAX_STORIES_PER_DAY;
  const newsDate = istDate(deps.now?.() ?? new Date());
  const randomId = deps.randomId ?? randomUUID;

  const receipt = (r: Omit<Receipt, "news_date">): Receipt => {
    const full = { ...r, news_date: newsDate };
    log({ code: full.code, region: full.region, record_id: full.record_id, ms: Date.now() - started });
    return full;
  };

  const parsed = validate(args);
  if (!parsed.ok) {
    return receipt({
      saved: false,
      code: "invalid_input",
      message: `Invalid input: ${parsed.problems.join("; ")}. Fix it and resend.`,
      record_id: null,
      region: normalizeRegion((args as Record<string, unknown> | null)?.region),
      saved_today: null,
      remaining_today: null,
    });
  }

  const input = parsed.value;
  const label = REGION_LABELS[input.region];
  const counts = (savedToday: number) => ({
    saved_today: savedToday,
    remaining_today: Math.max(0, maxPerDay - savedToday),
  });

  const linkOutcome = async (existing: { id: string; news_date: string }): Promise<Receipt> => {
    const today = await deps.store.countForDate(input.region, newsDate).catch(() => null);
    if (existing.news_date === newsDate) {
      return receipt({
        saved: true,
        code: "already_saved",
        message: `This link is already saved in ${label} today. It counts as saved: do not resend it.`,
        record_id: existing.id,
        region: input.region,
        ...(today === null ? { saved_today: null, remaining_today: null } : counts(today)),
      });
    }
    return receipt({
      saved: false,
      code: "duplicate",
      message: `This link was already published in ${label} on ${existing.news_date}. Skip it and pick a different story.`,
      record_id: existing.id,
      region: input.region,
      ...(today === null ? { saved_today: null, remaining_today: null } : counts(today)),
    });
  };

  const serverError = (detail: string): Receipt => {
    console.error(JSON.stringify({ tool: TOOL_NAME, event: "server_error", region: input.region, detail }));
    return receipt({
      saved: false,
      code: "server_error",
      message: "Temporary server error. Retry the same call once; if it fails again, move on.",
      record_id: null,
      region: input.region,
      saved_today: null,
      remaining_today: null,
    });
  };

  // 1. Duplicate / retry check + daily cap, before spending time on the image.
  let savedToday: number;
  try {
    const existing = await deps.store.findByLink(input.region, input.link);
    if (existing) return await linkOutcome(existing);

    savedToday = await deps.store.countForDate(input.region, newsDate);
  } catch (error) {
    return serverError(String(error));
  }

  if (savedToday >= maxPerDay) {
    return receipt({
      saved: false,
      code: "daily_limit_reached",
      message: `${label} already has ${savedToday} stories for ${newsDate} (max ${maxPerDay}). Stop sending ${label} stories today.`,
      record_id: null,
      region: input.region,
      ...counts(savedToday),
    });
  }

  // 2. Image: download / decode, validate, re-encode to WebP.
  let image: PreparedImage;
  try {
    image = await deps.prepareImage(input.image);
  } catch (error) {
    if (error instanceof ImageError) {
      return receipt({
        saved: false,
        code: "image_failed",
        message: `Image could not be used: ${error.message}. Make a fresh image and resend the same story.`,
        record_id: null,
        region: input.region,
        ...counts(savedToday),
      });
    }
    return serverError(String(error));
  }

  // 3. Upload to Storage.
  const imagePath = `${input.region}/${newsDate}/${randomId()}.${image.ext}`;
  let imageUrl: string;
  try {
    imageUrl = await deps.store.uploadImage(imagePath, image.bytes, image.contentType);
  } catch (error) {
    return serverError(String(error));
  }

  // 4. Insert the row; on any failure remove the uploaded image.
  try {
    const { id } = await deps.store.insert({
      region: input.region,
      category: input.category,
      title: input.title,
      summary: input.summary,
      image_url: imageUrl,
      image_path: imagePath,
      link: input.link,
      news_date: newsDate,
    });

    try {
      await deps.onSaved?.(input.region);
    } catch {
      // Cache revalidation is best-effort; realtime still updates open tabs.
    }

    const after = savedToday + 1;
    return receipt({
      saved: true,
      code: "saved",
      message: `Saved to the ${label} tab (${after}/${maxPerDay} today).`,
      record_id: id,
      region: input.region,
      ...counts(after),
    });
  } catch (error) {
    await deps.store.deleteImage(imagePath).catch(() => undefined);

    if (error instanceof StoreError && error.kind === "unique") {
      // Lost a race with an identical call: resolve to already_saved / duplicate.
      const existing = await deps.store.findByLink(input.region, input.link).catch(() => null);
      if (existing) return linkOutcome(existing);
    }
    if (error instanceof StoreError && error.kind === "daily_limit") {
      return receipt({
        saved: false,
        code: "daily_limit_reached",
        message: `${label} already has ${maxPerDay} stories for ${newsDate}. Stop sending ${label} stories today.`,
        record_id: null,
        region: input.region,
        ...counts(maxPerDay),
      });
    }
    return serverError(String(error));
  }
}
