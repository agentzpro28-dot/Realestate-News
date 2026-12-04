# Real Estate News

Daily real estate news for **Tamil Nadu · India · World**. A scheduled ChatGPT agent sends
5–10 stories per region through the MCP tool `send_realestate_news`. The website shows them
newest first and updates live.

- Production plan: [`docs/PLAN.md`](docs/PLAN.md)
- ChatGPT connector, agent prompt and receipt codes: [`docs/CHATGPT_AGENT.md`](docs/CHATGPT_AGENT.md)
- Database (run it in the Supabase SQL Editor): [`supabase/migrations/20261204000000_init_news.sql`](supabase/migrations/20261204000000_init_news.sql)
- Working rules for Claude Code: [`CLAUDE.md`](CLAUDE.md)

## Quick start

```bash
npm install
cp .env.example .env.local      # fill in the Supabase URL and keys
npm run dev                     # http://localhost:3000 → /tamilnadu
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server (design preview at `/dev/preview`) |
| `npm run lint` | ESLint |
| `npm run typecheck` | Route types + `tsc --noEmit` |
| `npm test` | Vitest (MCP protocol, tool logic, image pipeline, helpers) |
| `npm run build` | Production build |
| `npm run verify` | All four above, in order |

MCP endpoint: `POST /api/mcp` (stateless Streamable HTTP, no auth).
