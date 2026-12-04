import { revalidateTag } from "next/cache";

import { defaultImageDeps, prepareImage } from "@/lib/mcp/image";
import { createMcpServer, type ToolCallResult } from "@/lib/mcp/protocol";
import { sendNewsToolDefinition, sendRealestateNews, TOOL_NAME, type Receipt } from "@/lib/mcp/sendNews";
import { createSupabaseNewsStore } from "@/lib/news/store";
import { newsTag } from "@/lib/news/types";
import { istDate } from "@/lib/date";
import { getSupabaseAdmin } from "@/lib/supabase/server";

// Image download (15 s) + re-encode + upload fits easily; leave headroom.
export const maxDuration = 60;

function toToolResult(receipt: Receipt): ToolCallResult {
  return {
    content: [{ type: "text", text: JSON.stringify(receipt) }],
    structuredContent: receipt as unknown as Record<string, unknown>,
    isError: !receipt.saved,
  };
}

const server = createMcpServer({
  name: "realestate-news",
  title: "Real Estate News",
  version: "1.0.0",
  instructions:
    "Use send_realestate_news once per story to publish daily AI-in-real-estate news to the Tamil Nadu, India and World tabs. " +
    "Publish ONLY stories about how AI is used in real estate. Never data centres, general AI news or real estate news without AI. " +
    "Work one region at a time: Tamil Nadu, then India, then World. " +
    "A story is published only when the reply has saved: true. Up to 10 stories per region per day.",
  tools: [sendNewsToolDefinition],
  async callTool(name, args) {
    if (name !== TOOL_NAME) throw new Error(`unknown tool ${name}`);

    const client = getSupabaseAdmin();
    if (!client) {
      console.error(JSON.stringify({ tool: TOOL_NAME, event: "not_configured" }));
      return toToolResult({
        saved: false,
        code: "server_error",
        message: "Server is not configured (Supabase env vars missing). Stop and report this to the site owner.",
        record_id: null,
        region: null,
        news_date: istDate(),
        saved_today: null,
        remaining_today: null,
      });
    }

    const receipt = await sendRealestateNews(args, {
      store: createSupabaseNewsStore(client),
      prepareImage: (input) => prepareImage(input, defaultImageDeps),
      onSaved: (region) => revalidateTag(newsTag(region), { expire: 0 }),
    });
    return toToolResult(receipt);
  },
});

export async function POST(request: Request): Promise<Response> {
  return server.handlePost(request);
}

export function GET(): Response {
  return server.methodNotAllowed();
}

export function DELETE(): Response {
  return server.methodNotAllowed();
}

export function OPTIONS(): Response {
  return server.preflight();
}
