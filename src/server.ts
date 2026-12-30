#!/usr/bin/env node
/**
 * MCP "USB Plug" Wrapper (stdio JSON-RPC 2.0)
 *
 * How MCP works in 3 steps:
 *   1. The AI app (Claude Desktop, Cursor, etc.) launches this script and sends 1 JSON line per request.
 *   2. When the AI asks "tools/list", we send back the list of our 3 functions.
 *   3. When the AI asks "tools/call", we run the requested function from diagnostics.ts and print the JSON result.
 */
import * as readline from "node:readline";
import { inspectOpenApiSpec, isSafePublicUrl, redactLogSnippet } from "./diagnostics.ts";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const TOOLS = [
  {
    name: "redact_log_snippet",
    description: "Hide emails, Bearer tokens, API keys, and JWTs in an error log before analysing it with an AI.",
    inputSchema: {
      type: "object",
      properties: { logText: { type: "string", description: "Raw error log text" } },
      required: ["logText"],
    },
  },
  {
    name: "inspect_openapi_spec",
    description: "Read an OpenAPI / Swagger JSON file and count routes, auth schemes, and missing operationIds.",
    inputSchema: {
      type: "object",
      properties: { specJson: { type: "string", description: "Raw OpenAPI JSON string" } },
      required: ["specJson"],
    },
  },
  {
    name: "probe_http_endpoint",
    description: "Ping a public HTTPS API URL (read-only HEAD or GET) and return status code + response time in ms.",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Public HTTPS URL to test" },
        method: { type: "string", enum: ["HEAD", "GET"] },
      },
      required: ["url"],
    },
  },
];

function reply(payload: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

async function runTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  if (name === "redact_log_snippet") {
    return redactLogSnippet(String(args.logText ?? ""));
  }
  if (name === "inspect_openapi_spec") {
    return inspectOpenApiSpec(String(args.specJson ?? "{}"));
  }
  if (name === "probe_http_endpoint") {
    const check = isSafePublicUrl(String(args.url ?? ""));
    if (!check.ok || !check.parsed) {
      throw new Error(check.reason ?? "Blocked URL");
    }
    const method = args.method === "GET" ? "GET" : "HEAD";
    const started = performance.now();
    const res = await fetch(check.parsed, { method, redirect: "manual", signal: AbortSignal.timeout(8000) });
    return {
      status: res.status,
      ok: res.ok,
      latencyMs: Math.round(performance.now() - started),
      contentType: res.headers.get("content-type"),
    };
  }
  throw new Error(`Unknown tool: ${name}`);
}

// Listen line-by-line to requests sent by the AI assistant
const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on("line", async (line) => {
  if (!line.trim()) return;
  let req: JsonRpcRequest;
  try {
    req = JSON.parse(line) as JsonRpcRequest;
  } catch {
    return;
  }
  if (req.method === "notifications/initialized") return;

  try {
    if (req.method === "initialize") {
      reply({
        jsonrpc: "2.0",
        id: req.id ?? null,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "mcp-openapi-diagnostics", version: "1.1.0" },
        },
      });
    } else if (req.method === "tools/list") {
      reply({ jsonrpc: "2.0", id: req.id ?? null, result: { tools: TOOLS } });
    } else if (req.method === "tools/call") {
      const params = (req.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
      const output = await runTool(String(params.name ?? ""), params.arguments ?? {});
      reply({
        jsonrpc: "2.0",
        id: req.id ?? null,
        result: { content: [{ type: "text", text: JSON.stringify(output, null, 2) }] },
      });
    } else if (req.id !== undefined) {
      reply({ jsonrpc: "2.0", id: req.id, error: { code: -32601, message: `Unknown method: ${req.method}` } });
    }
  } catch (err) {
    reply({
      jsonrpc: "2.0",
      id: req.id ?? null,
      error: { code: -32000, message: err instanceof Error ? err.message : "Tool execution failed" },
    });
  }
});
