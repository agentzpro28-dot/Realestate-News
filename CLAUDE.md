# CLAUDE.md — Real Estate News

@AGENTS.md: Next.js 16.5 with Cache Components. Read `node_modules/next/dist/docs/` before writing Next.js code.

## Workflow rules (ALWAYS follow, every task, in this order)

1. **Write code**: make the change.
2. **Verify with npm**: run all of these and fix every error before going on:
   ```bash
   npm run lint        # ESLint
   npm run typecheck   # tsc --noEmit
   npm test            # Vitest unit + MCP tests
   npm run build       # Next.js production build
   ```
   (`npm run verify` runs all four in order.)
3. **Check with the Playwright MCP**: start `npm run dev`, open the affected pages
   in the Playwright MCP browser, take a screenshot, and read the console for
   errors. For UI changes, compare the card against the reference design below.
4. **Report**: say what changed, which commands passed (with output on failure),
   what Playwright showed, and what is still unverified. Never claim something
   works without running the check.

Do not skip a step. If a step can't run (for example, missing credentials), say so in the report.

## Project in one line

A scheduled ChatGPT agent calls the MCP tool `send_realestate_news` at `/api/mcp`.
The tool saves the story to Supabase (table `public.news`, bucket `news-images`).
The site shows three tabs, `/tamilnadu`, `/india` and `/world`, with the newest story first.
Editorial focus: **ONLY AI-in-real-estate news** (how AI is used in real estate). No data centres, no general AI news,
no non-AI real estate news, no padding. The agent works Tamil Nadu → India → World. See `docs/CHATGPT_AGENT.md`.

## Hard rules for this codebase

- **No ranks.** A story has no rank or slot. The `#N` badge on a card is its
  display position within that day: newest = #1.
- **Order**: `news_date` desc, then `created_at` desc. Today's stories are always at the top.
- **5–10 stories per region per day.** The server enforces a cap of 10, in the DB
  trigger and in the app.
- **MCP has no auth** (by design, so ChatGPT can connect). Never add a write
  RLS policy for `anon`. All writes go through the server's secret key.
- **Schema changes = a new SQL file** in `supabase/migrations/`. The owner runs it
  by hand in the Supabase SQL editor. Do not apply schema through the Supabase MCP.
  Every migration must be safe to run twice.
- **The secret key is server-only.** `lib/supabase/server.ts` imports `server-only`.
- **Never open, read, print or parse `.env*` files** (they hold API keys), not even to check
  names or formats. Verify configuration only by running the app (pages, `/api/mcp` receipts).
- **Images are re-encoded to WebP** with sharp before upload. The page only ever
  shows Supabase Storage URLs.
- Receipt codes (`saved`, `already_saved`, `duplicate`, `daily_limit_reached`,
  `invalid_input`, `image_failed`, `server_error`) are a contract with the agent
  prompt in `docs/CHATGPT_AGENT.md`. Change both together.

## Reference card design (match exactly)

**Layout: vertical only.** The feed is a single centered column (`max-w-4xl`, 896px), with ONE card per
row stacked top to bottom. That holds on every screen size. Never use a horizontal or multi-column grid.

The card is dark, with a rounded border:
- **Image**: full-width 16:9 image at the top, with a purple `#N` pill badge at its top-left.
- **Label row**: a purple uppercase label (category, default `TRENDING`), with the date `YYYY-MM-DD` right-aligned.
- **Title**: bold and white.
- **Summary**: grey, clamped to 4 lines, with a purple `See more ▼` toggle below.
- **Footer**: a purple `Read more ↗` link on the left and an outlined `Select` pill button on the right.

Dev-only preview with fixture data: `http://localhost:3000/dev/preview`. It returns 404 in production.

## Map

| Path | What |
| --- | --- |
| `app/api/mcp/route.ts` | MCP endpoint (stateless Streamable HTTP, JSON responses) |
| `lib/mcp/protocol.ts` | JSON-RPC / MCP method handling |
| `lib/mcp/sendNews.ts` | `send_realestate_news` tool logic, with injected deps |
| `lib/mcp/image.ts` | Image download/decode, SSRF guard, WebP re-encode |
| `lib/news/store.ts` | Supabase implementation of the `NewsStore` interface |
| `lib/news/queries.ts` | Feed reads (server + browser) |
| `components/*` | `NewsCard`, `NewsFeed` (realtime + load more + select), tabs |
| `supabase/migrations/*.sql` | Schema, run manually in the SQL editor |
| `docs/PLAN.md` | Production plan |
| `docs/CHATGPT_AGENT.md` | Agent instructions and receipt contract |
