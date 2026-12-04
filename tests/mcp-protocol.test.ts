import { beforeEach, describe, expect, it, vi } from "vitest";

import { createMcpServer, type ToolCallResult } from "@/lib/mcp/protocol";
import { sendNewsToolDefinition, sendRealestateNews, TOOL_NAME } from "@/lib/mcp/sendNews";

import { FakeStore } from "./fakeStore";

let store: FakeStore;

function makeServer() {
  return createMcpServer({
    name: "realestate-news",
    title: "Real Estate News",
    version: "1.0.0",
    instructions: "test",
    tools: [sendNewsToolDefinition],
    async callTool(_name, args): Promise<ToolCallResult> {
      const receipt = await sendRealestateNews(args, {
        store,
        prepareImage: async () => ({
          bytes: Buffer.from("RIFF0000WEBP"),
          contentType: "image/webp",
          ext: "webp",
          width: 1600,
          height: 900,
        }),
        now: () => new Date("2026-12-04T03:00:00Z"),
      });
      return {
        content: [{ type: "text", text: JSON.stringify(receipt) }],
        structuredContent: receipt,
        isError: !receipt.saved,
      };
    },
  });
}

function post(body: unknown) {
  return new Request("http://localhost/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  store = new FakeStore();
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("MCP endpoint (stateless Streamable HTTP)", () => {
  it("initialize negotiates the protocol version", async () => {
    const server = makeServer();
    const res = await server.handlePost(
      post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    const body = await res.json();
    expect(body.result.protocolVersion).toBe("2025-06-18");
    expect(body.result.capabilities.tools).toBeDefined();
    expect(body.result.serverInfo.name).toBe("realestate-news");
  });

  it("falls back to the latest version for unknown versions", async () => {
    const res = await makeServer().handlePost(post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } }));
    expect((await res.json()).result.protocolVersion).toBe("2025-11-25");
  });

  it("notifications get 202 with no body", async () => {
    const res = await makeServer().handlePost(post({ jsonrpc: "2.0", method: "notifications/initialized" }));
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("");
  });

  it("tools/list returns send_realestate_news with its schema", async () => {
    const res = await makeServer().handlePost(post({ jsonrpc: "2.0", id: 2, method: "tools/list" }));
    const { result } = await res.json();
    expect(result.tools).toHaveLength(1);
    expect(result.tools[0].name).toBe(TOOL_NAME);
    expect(result.tools[0].inputSchema.required).toEqual(["region", "title", "summary", "image", "link"]);
    // Editorial contract with the agent: ONLY AI-in-real-estate news, no data centres, no padding.
    const text = `${result.tools[0].description} ${result.tools[0].inputSchema.properties.category.description}`;
    expect(text).toMatch(/Send ONLY AI-in-real-estate news/);
    expect(text).toMatch(/Never send data centre stories/);
    expect(text).toMatch(/never pad with other news/);
    expect(text).toMatch(/"AI Valuation"/);
    expect(text).not.toMatch(/Data Centres|top general real estate news|then PropTech/);
  });

  it("tools/call saves a story and returns a receipt in text + structuredContent", async () => {
    const res = await makeServer().handlePost(
      post({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: TOOL_NAME,
          arguments: {
            region: "World",
            title: "Global REIT outlook improves",
            summary: "Rate cuts are expected to support listed real estate.",
            image: "https://cdn.example.com/x.png",
            link: "https://example.com/reit",
          },
        },
      }),
    );
    const { result } = await res.json();
    expect(result.isError).toBe(false);
    expect(result.structuredContent).toMatchObject({ saved: true, code: "saved", region: "world" });
    expect(JSON.parse(result.content[0].text)).toMatchObject({ saved: true });
    expect(store.rows).toHaveLength(1);
  });

  it("tools/call with a bad region is a tool error, not a protocol error", async () => {
    const res = await makeServer().handlePost(
      post({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: TOOL_NAME, arguments: { region: "Mars" } } }),
    );
    const body = await res.json();
    expect(body.error).toBeUndefined();
    expect(body.result.isError).toBe(true);
    expect(body.result.structuredContent.code).toBe("invalid_input");
  });

  it("unknown tool / method / bad JSON produce JSON-RPC errors", async () => {
    const server = makeServer();
    const unknownTool = await (await server.handlePost(post({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "send_news" } }))).json();
    expect(unknownTool.error.code).toBe(-32602);

    const unknownMethod = await (await server.handlePost(post({ jsonrpc: "2.0", id: 6, method: "sampling/createMessage" }))).json();
    expect(unknownMethod.error.code).toBe(-32601);

    const bad = await server.handlePost(post("{not json"));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.code).toBe(-32700);
  });

  it("supports ping and batches", async () => {
    const res = await makeServer().handlePost(
      post([
        { jsonrpc: "2.0", id: 7, method: "ping" },
        { jsonrpc: "2.0", method: "notifications/initialized" },
        { jsonrpc: "2.0", id: 8, method: "tools/list" },
      ]),
    );
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.map((r: { id: number }) => r.id)).toEqual([7, 8]);
  });

  it("GET is 405, OPTIONS is a CORS preflight", async () => {
    const server = makeServer();
    expect(server.methodNotAllowed().status).toBe(405);
    const pre = server.preflight();
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe("*");
  });
});
