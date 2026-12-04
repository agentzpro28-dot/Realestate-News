# Real Estate News: production plan

**Goal.** Every morning a scheduled ChatGPT agent finds up to 10 **AI-in-real-estate** stories (no data centres, no non-AI news) each for
**Tamil Nadu**, **India** and **World**. It sends them one by one to an MCP tool. The website
shows them in three tabs, newest first, with today's stories at the top. Each story is a
card that matches the reference design.

```
ChatGPT scheduled agent
   │  tools/call send_realestate_news  (one call per story, no auth)
   ▼
Vercel · Next.js 16  /api/mcp  ── validate → dedupe → daily cap → image → upload → insert
   │                                   │                                    │
   │                          Supabase Storage (news-images)        Supabase Postgres (public.news)
   │                                                                        │ realtime INSERT
   ▼                                                                        ▼
/tamilnadu  /india  /world  ◄── cached first page (revalidated on save) + live updates in open tabs
```

## 1. Stack and regions

| Piece | Choice | Why |
| --- | --- | --- |
| Web + API | Next.js 16.5 (App Router, Cache Components), Tailwind 4 | One deploy for the site and the MCP endpoint |
| Data | Supabase Postgres + Storage + Realtime | One table, one bucket, live updates with no polling |
| Hosting | Vercel, region `bom1` (Mumbai) | Close to Tamil Nadu readers |
| Supabase region | **ap-south-1 (Mumbai)** | Same region as Vercel. If your project is elsewhere, change `vercel.json` → `regions` to match (Singapore = `sin1`) |
| MCP server | Own minimal implementation (`lib/mcp/protocol.ts`), no SDK | Stateless Streamable HTTP, zero dependencies, fully unit-tested |

## 2. Database: `supabase/migrations/20261204000000_init_news.sql`

Run it in **Supabase → SQL Editor**. It is safe to run twice.

- **Table `public.news`** has these columns: `id, region, category, title, summary,
  image_url, image_path, link, news_date (IST), created_at`.
- **No rank column.** Order is `created_at desc`. The `#N` on a card is only its
  position within that day (newest = #1).
- **`unique (region, link)`**: the same article never appears twice in a tab.
  It may still appear in two different tabs.
- **Trigger `news_daily_limit`**: at most **10 stories per region per IST day**. It is
  race-safe through an advisory lock and protects the unauthenticated endpoint from spam.
- **RLS**: anyone can `select`. There are no insert/update/delete policies, and
  `anon`/`authenticated` have their write grants revoked. Only the server's secret key can write.
- **Realtime**: the table is added to `supabase_realtime`. The migration checks
  first, so a second run doesn't error.
- **Bucket `news-images`**: public read, 10 MB limit, image MIME types only. There are no
  upload policies; uploads use the secret key.
- **Indexes**: `(region, created_at desc, id desc)` for the feed, `(region, news_date)` for the cap.

## 3. MCP tool: `send_realestate_news`

The endpoint is `POST /api/mcp`. Speaking JSON-RPC 2.0:

- It supports `initialize`, `ping`, `tools/list` and `tools/call`.
- A request that carries only notifications gets `202`.
- `GET` and `DELETE` get `405`.
- CORS is open, so MCP Inspector works.

**Inputs**

| Field | Rule |
| --- | --- |
| `region` | "Tamil Nadu", "TN", "tamil-nadu", "India", "World"… in any case |
| `title` | Up to 300 characters |
| `summary` | Up to 5000 characters |
| `image` | A public https URL, a base64 data URI, or an object with `download_url` |
| `link` | An http(s) URL |
| `category` | Optional, up to 40 characters |

**Flow for each call**

1. Validate and normalize the input. Links lose `utm_*`, `fbclid` and `#fragment`.
   The region is mapped to `tamilnadu|india|world`.
2. Look up `(region, link)`:
   - found **today** → `already_saved` (`saved: true`). A retry after a lost reply never creates an extra story.
   - found on an **earlier day** → `duplicate`.
3. Check the daily count. If it is 10 or more → `daily_limit_reached`. Nothing has been downloaded yet.
4. Prepare the image:
   - **URL**: the SSRF guard blocks private and loopback IPs, and re-checks the host after each redirect (max 3). Standard ports only, 15 s timeout, 10 MB cap.
   - **base64**: decoded with the same 10 MB cap.
   - **Then**: check the magic bytes, then re-encode with sharp to **WebP, at most 1600 px wide**. Images under 200×100 are rejected.
5. Upload to `news-images/<region>/<YYYY-MM-DD>/<uuid>.webp`.
6. Insert the row. **If the insert fails, the uploaded image is deleted.** A unique-key race
   resolves to `already_saved` or `duplicate`. A trigger cap race resolves to `daily_limit_reached`.
7. Revalidate the region's cache tag, then reply with the receipt
   (`saved, code, message, record_id, region, news_date, saved_today, remaining_today`).

The receipt codes and the agent prompt are listed in [`CHATGPT_AGENT.md`](./CHATGPT_AGENT.md).

## 4. Website

| Route | Behaviour |
| --- | --- |
| `/` | 307 → `/tamilnadu` |
| `/tamilnadu`, `/india`, `/world` | Feed, grouped by day ("Today", "Yesterday", then the date) with the newest day first and the newest story first within a day |
| anything else | Real 404 |
| `/dev/preview` | Fixture preview for design checks. **404 in production** |

- **Caching**: the first 30 stories per region come from a `'use cache'` function tagged
  `news:<region>`. The MCP route calls `revalidateTag(…, { expire: 0 })` after each save,
  and a 1-minute background refresh backs that up.
- **Live**: the browser subscribes to Supabase Realtime (`INSERT` filtered by region),
  so new cards slide in without a refresh. The feed re-syncs on reconnect and when the tab
  becomes visible again. A "Live" badge shows the connection state.
- **Older news**: a "Load older news" button uses keyset pagination.
- **Card** (matches the reference): a 16:9 image with a purple `#N` pill, a purple uppercase
  category (default "TRENDING") and the date `YYYY-MM-DD`, a bold title, and a summary
  clamped to 4 lines with "See more ▼". The footer has "Read more ↗" (new tab) and a
  "Select" pill. Selecting cards opens a bar with **Copy links** (title + URL) and **Clear**.
- **Vertical layout only**: one card per row in a single centered column (max 896px)
  on every screen size, with no horizontal or multi-column grid. Dark theme.

## 5. Security model

The MCP endpoint has **no authentication**, as requested, so ChatGPT can connect.
Anyone who learns the URL could post stories. The limits on that:

- Writes go only through the server tool. The DB has no anon write path.
- Each tab takes at most 10 stories a day (DB trigger), so the worst case is bounded.
- Images are re-encoded, and private-network fetches are blocked.
- Duplicate links are refused.

Optional hardening, if you ever need it:
- Add a Vercel Firewall rate-limit rule on `/api/mcp` (for example 60 requests/minute per IP).
- Use a long, unguessable path, such as `/api/mcp-<random>`.
- Add OAuth, which ChatGPT connectors support.

To remove a spam story: Supabase → Table Editor → `news`, delete the row, and delete its
file in Storage (`image_path`).

## 6. Environment variables

Set these in `.env.local` and in Vercel (Production and Preview):

| Variable | Where it is used |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + server |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | Browser + server reads |
| `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) | **Server only**: MCP writes and uploads |

## 7. Go-live checklist

1. **Supabase**: create the project in Mumbai. In the SQL Editor, run the migration file.
   Check that the `news` table and the `news-images` bucket exist.
2. **Local**: `cp .env.example .env.local`, fill in the 3 values, then `npm install` and `npm run dev`.
3. **Local end-to-end**: run the curl calls in `CHATGPT_AGENT.md`.
   - The receipt should say `saved: true`, and the row and the `.webp` should appear in Supabase.
   - With `/tamilnadu` open, a second curl story should appear **without a refresh**.
4. **Verify**: `npm run verify` (lint → typecheck → tests → build).
5. **Deploy**: push to GitHub, import into Vercel, add the env vars and deploy.
   Check that `https://<app>.vercel.app/api/mcp` answers `initialize`. Then send one
   curl `tools/call` with a real image URL. sharp needs its Linux binary on Vercel, and the
   lockfile was made on Windows. If the receipt is `server_error` and the logs show a sharp load
   error, follow sharp's "cross-platform" install notes and redeploy.
6. **ChatGPT**: add the connector (no auth), do one manual run and check all 3 tabs,
   then schedule it daily at around 07:00 IST.
7. **Monitor** in Vercel → Logs. Every call logs `{"tool":"send_realestate_news","code":…,"region":…,"ms":…}`.

## 8. Tests (`npm test`)

**MCP protocol**: initialize and version negotiation, notifications → 202, tools/list,
tools/call → receipt, unknown tool/method, parse error, batches, GET 405, CORS.

**Tool logic**: these cases run against an in-memory store with the same constraints as the SQL:
- a story is saved,
- a bad region is refused,
- missing fields are listed,
- a failed image saves nothing,
- a same-day retry → `already_saved`,
- a later-day repeat → `duplicate`,
- the same link in another region is allowed,
- the 10/day cap,
- a failed insert deletes the image,
- a trigger-race error is mapped,
- an upload failure is handled,
- a revalidation failure is ignored.

**Image**: URL → WebP at 1600 px, redirects, base64, file objects, HTML-as-image rejected,
SSRF (metadata IP, private DNS, localhost), HTTP 404, oversize, sandbox paths, tiny images.

**Helpers**: region aliases, link normalization, IST date boundaries, grouping and merge order.

## 9. Later (not built)

- **Retention**: a scheduled cleanup of stories older than N days, plus their images.
- An `/admin` page to hide or delete a story without the Supabase dashboard.
- **Vercel Custom Metrics** (`metric()`) for saved/failed counts per region (Pro plan).
