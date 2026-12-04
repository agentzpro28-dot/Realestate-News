# ChatGPT agent setup

## 1. Add the connector (once)

In ChatGPT, open **Settings → Apps & Connectors → Advanced → Developer mode**, then **Create**:

| Field | Value |
| --- | --- |
| Name | Real Estate News |
| MCP Server URL | `https://realestate-news-ijua.vercel.app/api/mcp` |
| Authentication | **No authentication** |

Click **Refresh** on the connector whenever the tool definition changes.

## 2. Scheduled task prompt (copy and paste)

The editorial focus is **AI in real estate first**: how AI is used in real estate and how
it is changing the industry. When there isn't enough real AI news, the agent falls back to
PropTech and digital real estate, then to top general real estate news, until it has
5–10 stories per region.

```text
Every morning, publish today's real estate news to my website with the
send_realestate_news tool. The site's main focus is AI IN REAL ESTATE: how AI is
used in real estate and how it is transforming the industry and its trends.

Do the three regions separately: Tamil Nadu, India, World. For EACH region, aim for
5–10 stories, chosen in this priority order:

  TIER 1: AI in real estate (always look here first, and take every good story)
  - AI property valuation and pricing, AI home search and recommendations,
    AI chatbots and virtual agents, generative AI for listings and marketing
  - AI in construction (design, BIM, robotics, site safety, project tracking)
  - AI in property and facility management, smart buildings, energy optimisation
  - AI in home loans, underwriting, fraud checks and title or document verification
  - AI data centres driving land, power and real estate demand
  - PropTech companies launching or funding AI products; AI rules affecting housing
  - Region hints:
    Tamil Nadu: Chennai/Coimbatore developers and PropTech startups using AI,
      AI data centres around Chennai (Ambattur, Sriperumbudur, Oragadam),
      AI and GCC office leasing in Chennai, TN government AI or digital initiatives.
    India: NoBroker, Square Yards, Housing.com, MagicBricks, 99acres AI features,
      AI data centre and GCC leasing booms, banks and HFCs using AI for home loans.
    World: Zillow, Redfin, CoStar, Compass and other PropTech AI tools, AI valuation
      models, AI in construction, AI data centre real estate, AI housing regulation.

  TIER 2: PropTech and digital real estate (only if Tier 1 has fewer than 5)
  - Online registration and digital land records (e.g. Tamil Nadu e-registration,
    TNRERA and CMDA online approvals, India's digital land records), smart city
    projects, construction technology, real estate tech funding.

  TIER 3: Top general real estate news (only to reach 5 stories in total)
  - Tamil Nadu: Chennai, Coimbatore, Madurai, Trichy housing, metro and
    infrastructure, TNRERA, CMDA/DTCP, plots, commercial, IT parks.
  - India: RBI rates, RERA, housing sales and launches, policy and budget, REITs.
  - World: US, UK, Europe, China, Gulf property markets, REITs, interest rates.

Never invent or pad stories. If even Tier 3 gives fewer than 5 real stories, send what
you have. Never send more than 10 stories per region.

For EACH story:
1. Use real news from a reputable publisher. Tier 1 (AI) stories may be up to 7 days
   old; Tier 2 and Tier 3 stories must be from the last 48 hours.
   `link` = the original article URL.
2. title: a clear headline in your own words, under 120 characters.
3. summary: 3–6 factual sentences in plain text (no markdown, no bullet points).
   For AI stories, explain HOW AI is used and WHAT it changes for buyers,
   developers, agents or investors (the transformation or trend).
4. category: exactly one of
   AI, PropTech, Data Centres, Construction Tech, Smart City, Digital Registration,
   Market, Policy, Infrastructure, Housing, Commercial, Finance.
   Every Tier 1 story uses "AI" (or "Data Centres" for AI data centre stories).
5. image: make ONE landscape (16:9) image for the story. Prefer a public https URL.
   Otherwise send a base64 data URI of a JPEG under 2.5 MB (data:image/jpeg;base64,...).
6. Call send_realestate_news ONCE per story. Never put two stories in one call.

SENDING ORDER (important): the website shows the newest story at the top, so the LAST
story you send in a region becomes #1. Within each region send Tier 3 first, then
Tier 2, then Tier 1 (AI). Send the strongest AI story LAST so AI news sits at the top.

A story counts as published ONLY when the reply says saved: true.
Read the "code" in every reply:
- saved or already_saved → done. Do NOT send it again.
- duplicate            → it was published on an earlier day. Skip it and pick a different story.
- image_failed         → make a fresh image and resend the SAME story right away
                         (at most 2 retries, then skip the story).
- invalid_input        → fix the field named in "message" and resend.
- daily_limit_reached  → that region is full for today (10). Stop sending for it.
- server_error         → retry the same call once; if it fails again, skip it.
- No receipt at all (an HTTP error such as "request too large") → resend once with a
  smaller JPEG image (or an image URL); if it fails again, skip the story.

At the end, report for Tamil Nadu, India and World: how many stories were saved and
how many of them were AI stories. List any story that was not saved, with its code.
```

## 3. Receipt contract

Every call returns a JSON receipt, both in the text content and in `structuredContent`:

```json
{
  "saved": true,
  "code": "saved",
  "message": "Saved to the Tamil Nadu tab (3/10 today).",
  "record_id": "1b6c…",
  "region": "tamilnadu",
  "news_date": "2026-12-04",
  "saved_today": 3,
  "remaining_today": 7
}
```

| code | saved | meaning | agent action |
| --- | --- | --- | --- |
| `saved` | true | New story stored | Move on |
| `already_saved` | true | Same link already stored **today** (a retry) | Don't resend |
| `duplicate` | false | Same link stored on an **earlier** day | Pick another story |
| `image_failed` | false | Image unreachable, not an image, too big or too small | New image, resend |
| `invalid_input` | false | Bad region, empty title, bad link… (`message` lists every problem) | Fix and resend |
| `daily_limit_reached` | false | Region already has 10 stories today | Stop for that region |
| `server_error` | false | Supabase or storage hiccup, or missing config | Retry once |

These codes live in `lib/mcp/sendNews.ts`. Change the code and this prompt together.

## 4. Manual test with curl (Git Bash)

```bash
URL=http://localhost:3000/api/mcp   # or https://realestate-news-ijua.vercel.app/api/mcp

curl -s -X POST $URL -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl","version":"1"}}}'

curl -s -X POST $URL -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'

curl -s -X POST $URL -H "content-type: application/json" -d '{
  "jsonrpc":"2.0","id":3,"method":"tools/call",
  "params":{"name":"send_realestate_news","arguments":{
    "region":"Tamil Nadu",
    "title":"Test story: Chennai metro phase 2 lifts OMR demand",
    "summary":"This is a test story sent with curl.",
    "image":"https://picsum.photos/1600/900.jpg",
    "link":"https://example.com/test-story-1",
    "category":"Test"}}}'
```
