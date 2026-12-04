import { beforeEach, describe, expect, it, vi } from "vitest";

import { ImageError, type PreparedImage } from "@/lib/mcp/image";
import { sendRealestateNews, type SendNewsDeps } from "@/lib/mcp/sendNews";
import { StoreError } from "@/lib/news/store";

import { FakeStore } from "./fakeStore";

const TODAY = new Date("2026-12-04T03:00:00Z"); // 08:30 IST, 4 Dec
const TOMORROW = new Date("2026-12-05T03:00:00Z");

const goodImage: PreparedImage = {
  bytes: Buffer.from("RIFF0000WEBP"),
  contentType: "image/webp",
  ext: "webp",
  width: 1600,
  height: 900,
};

function story(overrides: Record<string, unknown> = {}) {
  return {
    region: "Tamil Nadu",
    title: "Chennai metro phase 2 boosts OMR demand",
    summary: "Approval of the corridor is lifting enquiries along OMR.",
    image: "https://cdn.example.com/a.png",
    link: "https://news.example.com/chennai-metro?utm_source=x",
    ...overrides,
  };
}

let store: FakeStore;
let deps: SendNewsDeps;
let ids: number;

beforeEach(() => {
  store = new FakeStore();
  ids = 0;
  deps = {
    store,
    prepareImage: vi.fn(async () => goodImage),
    now: () => TODAY,
    randomId: () => `rand${++ids}`,
    onSaved: vi.fn(),
  };
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("send_realestate_news", () => {
  it("saves a story: row + image, normalized region and link", async () => {
    const r = await sendRealestateNews(story({ category: "  Infrastructure " }), deps);

    expect(r).toMatchObject({
      saved: true,
      code: "saved",
      region: "tamilnadu",
      news_date: "2026-12-04",
      saved_today: 1,
      remaining_today: 9,
    });
    expect(r.record_id).toBe("id-1");
    expect(store.rows[0]).toMatchObject({
      region: "tamilnadu",
      category: "Infrastructure",
      link: "https://news.example.com/chennai-metro",
      image_path: "tamilnadu/2026-12-04/rand1.webp",
      news_date: "2026-12-04",
    });
    expect(store.rows[0].image_url).toMatch(/^https:\/\/proj\.supabase\.co\/storage\/v1\/object\/public\/news-images\//);
    expect(store.files.size).toBe(1);
    expect(deps.onSaved).toHaveBeenCalledWith("tamilnadu");
  });

  it("refuses an unknown region without touching storage", async () => {
    const r = await sendRealestateNews(story({ region: "Kerala" }), deps);
    expect(r).toMatchObject({ saved: false, code: "invalid_input" });
    expect(r.message).toMatch(/region must be/);
    expect(store.rows).toHaveLength(0);
    expect(deps.prepareImage).not.toHaveBeenCalled();
  });

  it("refuses a bad link and missing fields, listing every problem", async () => {
    const r = await sendRealestateNews({ region: "India", link: "ftp://x" }, deps);
    expect(r.code).toBe("invalid_input");
    expect(r.message).toMatch(/title is required/);
    expect(r.message).toMatch(/summary is required/);
    expect(r.message).toMatch(/link must be/);
    expect(r.message).toMatch(/image is required/);
  });

  it("a failed image saves nothing and asks for a fresh image", async () => {
    deps.prepareImage = vi.fn(async () => {
      throw new ImageError("image URL returned HTTP 403");
    });
    const r = await sendRealestateNews(story(), deps);
    expect(r).toMatchObject({ saved: false, code: "image_failed" });
    expect(r.message).toMatch(/HTTP 403/);
    expect(store.rows).toHaveLength(0);
    expect(store.files.size).toBe(0);
  });

  it("a retry of the same story on the same day is already_saved (counts as saved, no new row)", async () => {
    const first = await sendRealestateNews(story(), deps);
    const retry = await sendRealestateNews(story({ link: "https://news.example.com/chennai-metro#top" }), deps);
    expect(retry).toMatchObject({ saved: true, code: "already_saved", record_id: first.record_id, saved_today: 1 });
    expect(store.rows).toHaveLength(1);
    expect(store.files.size).toBe(1);
  });

  it("the same link on a later day is a duplicate", async () => {
    await sendRealestateNews(story(), deps);
    deps.now = () => TOMORROW;
    const r = await sendRealestateNews(story(), deps);
    expect(r).toMatchObject({ saved: false, code: "duplicate" });
    expect(r.message).toMatch(/2026-12-04/);
    expect(store.rows).toHaveLength(1);
  });

  it("the same link in a different region is allowed", async () => {
    await sendRealestateNews(story(), deps);
    const r = await sendRealestateNews(story({ region: "India" }), deps);
    expect(r).toMatchObject({ saved: true, code: "saved", region: "india" });
  });

  it("enforces 10 stories per region per day", async () => {
    for (let i = 0; i < 10; i++) {
      const r = await sendRealestateNews(story({ link: `https://news.example.com/s${i}` }), deps);
      expect(r.saved).toBe(true);
    }
    const r = await sendRealestateNews(story({ link: "https://news.example.com/s11" }), deps);
    expect(r).toMatchObject({ saved: false, code: "daily_limit_reached", saved_today: 10, remaining_today: 0 });
    expect(deps.prepareImage).toHaveBeenCalledTimes(10);

    // Other regions and the next day are unaffected.
    expect((await sendRealestateNews(story({ region: "World", link: "https://news.example.com/w" }), deps)).saved).toBe(true);
    deps.now = () => TOMORROW;
    expect((await sendRealestateNews(story({ link: "https://news.example.com/s12" }), deps)).saved).toBe(true);
  });

  it("removes the uploaded image when the insert fails", async () => {
    store.failNextInsert = new StoreError("other", "connection reset");
    const r = await sendRealestateNews(story(), deps);
    expect(r).toMatchObject({ saved: false, code: "server_error" });
    expect(store.files.size).toBe(0);
  });

  it("maps a DB daily-limit trigger error (race) to daily_limit_reached and cleans up", async () => {
    store.failNextInsert = new StoreError("daily_limit", "daily_limit_reached");
    const r = await sendRealestateNews(story(), deps);
    expect(r).toMatchObject({ saved: false, code: "daily_limit_reached" });
    expect(store.files.size).toBe(0);
  });

  it("returns server_error when storage upload fails", async () => {
    store.failUpload = true;
    const r = await sendRealestateNews(story(), deps);
    expect(r).toMatchObject({ saved: false, code: "server_error" });
    expect(store.rows).toHaveLength(0);
  });

  it("still saves when cache revalidation throws", async () => {
    deps.onSaved = () => {
      throw new Error("revalidate failed");
    };
    const r = await sendRealestateNews(story(), deps);
    expect(r.saved).toBe(true);
  });
});
