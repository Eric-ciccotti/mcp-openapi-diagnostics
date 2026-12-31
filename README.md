# mcp-openapi-diagnostics

### What is this, in plain English?

> **Note:** Small personal Node.js / MCP helper script prototyped with AI coding agents (Gemini / Claude) and checked with `node:test` — not a commercial product, just a lightweight side utility to strip secrets from logs and sanity-check OpenAPI files.

When developers try to fix a software bug, they often copy-paste an error log into an AI assistant (like Claude or Cursor) to ask for help.

**The problem:** Real error logs often contain **customer email addresses** and **secret digital keys** — pasting them directly into an AI is a privacy leak.

**What this small tool does:** It acts like a **safety filter and mini-inspector** plugged directly into your AI assistant (using **MCP**, the standard "USB plug" for AI tools). It gives the AI **3 simple buttons**, written in ~100 lines of plain TypeScript with **zero external dependencies**:

---

### Concrete Examples (Before & After)

#### 1. `redact_log_snippet` — Hide secrets & emails before the AI reads a log
- **Before (unsafe to paste into AI):**
  ```text
  2026-12-30 ERROR Customer marie.dupont@gmail.com failed payment (Auth: Bearer secret_live_token_987654321)
  ```
- **After (safe to send to AI):**
  ```text
  2026-12-30 ERROR Customer [REDACTED_EMAIL] failed payment (Auth: Bearer [REDACTED_TOKEN])
  ```

#### 2. `inspect_openapi_spec` — Check an API documentation file (Swagger / OpenAPI)
Give it a `swagger.json` file and it immediately summarizes what is inside and what is incomplete:
```json
{
  "title": "Shop Orders API",
  "endpointCount": 1,
  "operationCount": 2,
  "missingOperationIds": ["POST /orders"],
  "securitySchemes": ["bearerAuth"]
}
```

#### 3. `probe_http_endpoint` — Check if a public API is online (like a mini Postman)
Ask your AI: *"Check if `https://api.github.com` is responding."*
- Returns `{ "status": 200, "ok": true, "latencyMs": 78 }`
- **Built-in safety:** Automatically blocks `localhost` and private company IP addresses (`127.0.0.1`, `192.168.x.x`, `10.x.x.x`) so the AI can never poke internal machines.

---

### Try it live in 1 click in your browser (zero install)

👉 **Live Inspector:** https://eric-ciccotti.github.io/mcp-openapi-diagnostics/

*(You can also pass any CORS-enabled OpenAPI JSON URL directly via `?url=https://...`)*

---

### Or run it locally in 10 seconds (no AI setup needed)

Requires **Node.js 22.6+** (which runs TypeScript directly with zero install step):

```bash
git clone https://github.com/Eric-ciccotti/mcp-openapi-diagnostics.git
cd mcp-openapi-diagnostics

# 1. See a visual Before/After demo in your terminal:
npm run demo

# 2. Run the automated unit tests:
npm test
```

---

### How to plug it into Claude Desktop or Cursor (MCP)

Add these lines to your AI assistant's MCP config file (`claude_desktop_config.json` or `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "openapi-diagnostics": {
      "command": "node",
      "args": [
        "--experimental-strip-types",
        "/ABSOLUTE/PATH/TO/mcp-openapi-diagnostics/src/server.ts"
      ]
    }
  }
}
```

Once added, you can simply tell your AI in plain words:
- *"Clean this error log with `redact_log_snippet` and help me find the bug."*
- *"Check this `swagger.json` file for missing operationIds."*
- *"Ping `https://api.github.com` and tell me its response time."*

---

### How the code is organized (4 small files)

- `src/diagnostics.ts` — The 3 plain TypeScript functions (`.replace()` regexes, `JSON.parse()`, URL safety check).
- `src/server.ts` — The MCP wrapper that listens to the AI assistant and calls those 3 functions.
- `src/demo.ts` — Visual terminal demo (`npm run demo`).
- `tests/diagnostics.test.mjs` — Automated tests (`npm test`).

## License

MIT — Eric Ciccotti
