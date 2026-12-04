# ChatGPT agent setup

## 1. Add the connector (once)

In ChatGPT, open **Settings → Apps & Connectors → Advanced → Developer mode**, then **Create**:

| Field | Value |
| --- | --- |
| Name | Real Estate News |
| MCP Server URL | `https://<your-app>.vercel.app/api/mcp` |
| Authentication | **No authentication** |

Click **Refresh** on the connector whenever the tool definition changes.

## 2. Scheduled task prompt (copy and paste)

```text
Every morning, publish today's real estate news to my website with the
send_realestate_news tool. Do the three regions separately:

- Tamil Nadu: 5–10 stories (Chennai, Coimbatore, Madurai, Trichy; TNRERA, CMDA/DTCP,
  metro and infrastructure, housing, plots, commercial, IT parks).
- India: 5–10 national stories (RBI rates, RERA, housing sales and launches in top
  cities, policy and budget, developers, REITs, home loans).
- World: 5–10 global stories (US, UK, Europe, China, Gulf property markets,
  global REITs, interest rates, commercial real estate).

For EACH story:
1. Use real news from the last 24–48 hours from a reputable publisher.
   `link` = the original article URL.
2. title: a clear headline in your own words, under 120 characters.
3. summary: 3–6 factual sentences in plain text (no markdown, no bullet points).
4. category: one or two words, e.g. Policy, Market, Infrastructure, Housing,
   Commercial, Finance.
5. image: make ONE landscape (16:9) image for the story. Prefer a public https URL.
   Otherwise send a base64 data URI of a JPEG under 2.5 MB (data:image/jpeg;base64,...).
6. Call send_realestate_news ONCE per story. Never put two stories in one call.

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

At the end, report how many stories were saved for Tamil Nadu, India and World,
and list any story that was not saved, with its code.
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
URL=http://localhost:3000/api/mcp   # or https://<your-app>.vercel.app/api/mcp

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
