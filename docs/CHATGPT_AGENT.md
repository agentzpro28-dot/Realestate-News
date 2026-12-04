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

The site publishes **only AI-in-real-estate news**: stories about how AI is used to buy,
sell, rent, value, finance, design, build or manage property. Data centre stories, general
AI news and general real estate news are excluded. The agent works one region at a time,
**Tamil Nadu → India → World**.

```text
Every morning, publish today's AI-IN-REAL-ESTATE news to my website with the
send_realestate_news tool.

=====================================================================
WHAT COUNTS (the ONLY kind of story you may send)
A story qualifies ONLY if the article is about AI being USED IN REAL ESTATE:
AI used to buy, sell, rent, value, price, finance, insure, design, build,
inspect or manage homes, land, offices or other property.

Examples that QUALIFY:
- AI property valuation / price prediction tools, AI home-search and
  recommendation features on property portals
- AI chatbots or virtual agents for buyers, tenants or brokers
- Generative AI for property listings, virtual staging, 3D/virtual tours
- AI in construction: design, BIM, site monitoring, safety, project tracking
- AI in property / facility management, smart-building AI, tenant services
- AI in home loans: underwriting, credit checks, fraud and document checks
- Developers, brokers or PropTech companies launching or funding AI products
  for real estate; government use of AI in land records, registration or
  property approvals; rules about AI in housing

NEVER send these (even if they mention AI or real estate):
- Data centres of any kind (building, land, leasing, power or investment for
  data centres)
- Office or GCC leasing by AI / tech companies
- General AI news with no real estate use (AI models, AI company funding,
  AI stocks, chips)
- General real estate news with no AI in it (sales, prices, launches, rates,
  policy, infrastructure, metro)
=====================================================================

BEFORE SENDING ANY STORY, ask: "Does this article explain how AI is used in a
real estate activity?" If the answer is not a clear YES, do NOT send it.

=====================================================================
WORK STRICTLY ONE REGION AT A TIME, IN THIS EXACT ORDER:
    1) Tamil Nadu   →   2) India   →   3) World
Finish a region completely before you start the next one.
=====================================================================

For EACH region, do these four steps in order:

STEP A: SEARCH (this region only)
  Search for AI-in-real-estate news for THIS region, for example:
    Tamil Nadu: "AI real estate Chennai", "PropTech AI Chennai", "AI property
      valuation Tamil Nadu", "AI construction Chennai", Chennai/Coimbatore
      developers or startups using AI, TN government AI in land records or
      registration.
    India: "AI real estate India", "PropTech AI India", AI features from
      NoBroker, Square Yards, Housing.com, MagicBricks, 99acres; Indian
      developers using AI; banks / HFCs using AI for home loans.
    World: "AI in real estate", "PropTech AI", AI tools from Zillow, Redfin,
      CoStar, Compass, Rightmove; AI valuation, AI in construction, AI
      property management, AI housing regulation.

STEP B: PICK
  Pick up to 10 stories that pass the check above (aim for 5–10).
  If fewer real AI-in-real-estate stories exist for this region, send only
  those, even if that is 1 or 2. NEVER fill up with other news.
  Order them so the strongest story is sent LAST (the website shows the
  newest story at the top, so the last one sent becomes #1).

STEP C: IMAGE, THEN SEND, ONE STORY AT A TIME
  For the next story in your list:
    1. Make ONE landscape (16:9) image for this story.
    2. Straight away, call send_realestate_news ONCE for this story,
       with region = the region you are working on.
    3. Read the reply code (rules below) and deal with it.
  Then move to the next story: image → send → reply → next story.

STEP D: FINISH THE REGION
  When every picked story is saved or skipped (or the reply says
  daily_limit_reached), go to STEP A for the next region.

---------------------------------------------------------------------
STORY RULES (every story)
1. Real news from a reputable publisher, published in the last 7 days.
   link = the original article URL.
2. title: a clear headline in your own words, under 120 characters, that
   makes the AI use obvious.
3. summary: 3–6 factual sentences in plain text (no markdown, no bullets).
   Explain HOW AI is used and WHAT it changes for buyers, sellers, tenants,
   developers, brokers or lenders.
4. category: exactly one of
   AI Valuation, AI Search, AI Chatbots, AI Listings, AI Construction,
   AI Property Management, AI Home Loans, AI PropTech, AI Policy.
5. image: a public https URL (preferred), or a base64 data URI of a JPEG
   under 2.5 MB (data:image/jpeg;base64,...). The image should show AI being
   used with property (no fake logos or brand names).
6. One story per call. Never put two stories in one call.

---------------------------------------------------------------------
REPLY CODES: a story counts as published ONLY when the reply says saved: true.
- saved or already_saved → done. Do NOT send it again. Go to the next story.
- duplicate            → already published on an earlier day. Skip it; pick
                         another AI-in-real-estate story for the SAME region
                         if one exists.
- image_failed         → make a fresh image and resend the SAME story right away
                         (at most 2 retries, then skip the story).
- invalid_input        → fix the field named in "message" and resend.
- daily_limit_reached  → this region is full for today (10). Move to the next region.
- server_error         → retry the same call once; if it fails again, skip it.
- No receipt at all (an HTTP error such as "request too large") → resend once with
  a smaller JPEG image (or an image URL); if it fails again, skip the story.

---------------------------------------------------------------------
FINAL REPORT (only after World is finished)
For Tamil Nadu, India and World: how many AI-in-real-estate stories were saved,
with their titles. List any story that was not saved, with its code.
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
