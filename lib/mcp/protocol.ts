/**
 * Minimal, dependency-free MCP server over stateless Streamable HTTP.
 *
 * - POST: JSON-RPC request(s) in, JSON response out (no sessions, no SSE).
 * - A POST with only notifications/responses gets 202 Accepted.
 * - GET / DELETE: 405 (this server offers no server-initiated stream or sessions).
 * See https://modelcontextprotocol.io/specification (transports: Streamable HTTP).
 */

export const SUPPORTED_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;
const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];

export const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers":
    "content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-protocol-version, mcp-session-id",
  "access-control-max-age": "86400",
};

type JsonRpcId = string | number;

type JsonRpcResponse =
  | { jsonrpc: "2.0"; id: JsonRpcId | null; result: unknown }
  | { jsonrpc: "2.0"; id: JsonRpcId | null; error: { code: number; message: string; data?: unknown } };

export type ToolDefinition = { name: string; [key: string]: unknown };

export type ToolCallResult = {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

export type McpServerOptions = {
  name: string;
  title: string;
  version: string;
  instructions?: string;
  tools: ToolDefinition[];
  callTool: (name: string, args: unknown) => Promise<ToolCallResult>;
};

const ok = (id: JsonRpcId, result: unknown): JsonRpcResponse => ({ jsonrpc: "2.0", id, result });
const fail = (id: JsonRpcId | null, code: number, message: string): JsonRpcResponse => ({
  jsonrpc: "2.0",
  id,
  error: { code, message },
});

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...CORS_HEADERS },
  });
}

function isValidId(id: unknown): id is JsonRpcId {
  return typeof id === "string" || (typeof id === "number" && Number.isFinite(id));
}

export function createMcpServer(options: McpServerOptions) {
  async function handleMessage(message: unknown): Promise<JsonRpcResponse | null> {
    if (!message || typeof message !== "object" || Array.isArray(message)) {
      return fail(null, -32600, "Invalid Request");
    }
    const msg = message as Record<string, unknown>;
    const hasId = "id" in msg && msg.id !== undefined && msg.id !== null;

    if (msg.jsonrpc !== "2.0") return hasId && isValidId(msg.id) ? fail(msg.id, -32600, "Invalid Request") : null;
    if (typeof msg.method !== "string") return null; // a client response (e.g. to ping): nothing to answer
    if (!hasId) return null; // notification (notifications/initialized, cancelled, ...)
    if (!isValidId(msg.id)) return fail(null, -32600, "Invalid Request: bad id");

    const id = msg.id;
    const params = (msg.params && typeof msg.params === "object" ? msg.params : {}) as Record<string, unknown>;

    switch (msg.method) {
      case "initialize": {
        const requested = params.protocolVersion;
        const protocolVersion = (SUPPORTED_PROTOCOL_VERSIONS as readonly unknown[]).includes(requested)
          ? (requested as string)
          : LATEST_PROTOCOL_VERSION;
        return ok(id, {
          protocolVersion,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: options.name, title: options.title, version: options.version },
          ...(options.instructions ? { instructions: options.instructions } : {}),
        });
      }
      case "ping":
        return ok(id, {});
      case "tools/list":
        return ok(id, { tools: options.tools });
      case "tools/call": {
        const name = params.name;
        if (typeof name !== "string" || !options.tools.some((t) => t.name === name)) {
          return fail(id, -32602, `Unknown tool: ${String(name)}`);
        }
        const result = await options.callTool(name, params.arguments ?? {});
        return ok(id, result);
      }
      case "resources/list":
        return ok(id, { resources: [] });
      case "resources/templates/list":
        return ok(id, { resourceTemplates: [] });
      case "prompts/list":
        return ok(id, { prompts: [] });
      default:
        return fail(id, -32601, `Method not found: ${msg.method}`);
    }
  }

  async function handlePost(request: Request): Promise<Response> {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json(400, fail(null, -32700, "Parse error: body must be JSON"));
    }

    const batch = Array.isArray(body);
    const messages = batch ? (body as unknown[]) : [body];
    if (messages.length === 0) return json(400, fail(null, -32600, "Invalid Request: empty batch"));

    const responses: JsonRpcResponse[] = [];
    for (const message of messages) {
      try {
        const response = await handleMessage(message);
        if (response) responses.push(response);
      } catch (error) {
        const id = (message as { id?: unknown })?.id;
        console.error(JSON.stringify({ event: "mcp_internal_error", error: String(error) }));
        responses.push(fail(isValidId(id) ? id : null, -32603, "Internal error"));
      }
    }

    if (responses.length === 0) {
      return new Response(null, { status: 202, headers: CORS_HEADERS });
    }
    return json(200, batch ? responses : responses[0]);
  }

  function methodNotAllowed(): Response {
    return new Response(JSON.stringify(fail(null, -32000, "Method not allowed. Use POST.")), {
      status: 405,
      headers: { "content-type": "application/json", allow: "POST, OPTIONS", ...CORS_HEADERS },
    });
  }

  function preflight(): Response {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  return { handlePost, methodNotAllowed, preflight, handleMessage };
}
