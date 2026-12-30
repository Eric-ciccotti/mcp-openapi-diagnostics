/**
 * The 3 core helper functions of this project.
 * Zero external libraries — just standard TypeScript / JavaScript:
 *   1. redactLogSnippet()   -> .replace() with Regex to mask emails & secret tokens
 *   2. inspectOpenApiSpec() -> JSON.parse() + loop to check an API Swagger file
 *   3. isSafePublicUrl()    -> new URL() check before calling fetch()
 */

export interface OpenApiAuditResult {
  title: string;
  version: string;
  openapiVersion: string;
  endpointCount: number;
  operationCount: number;
  missingOperationIds: string[];
  securitySchemes: string[];
}

// Private / local addresses that should NEVER be probed from an AI tool
const PRIVATE_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|\[?fc[0-9a-f]{2}:.*|\[?fe80:.*)$/i;

/**
 * 1. CLEAN LOGS BEFORE AI:
 * Replaces sensitive tokens, API keys, JWTs, and email addresses with [REDACTED_...]
 * so you can safely paste an error log into an AI assistant without leaking customer data.
 */
export function redactLogSnippet(input: string): { redacted: string; replacements: number } {
  let count = 0;
  const rules: Array<[RegExp, string]> = [
    // JWT tokens (three base64 segments separated by dots: eyJ...)
    [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, "[REDACTED_JWT]"],
    // Authorization: Bearer <secret>
    [/(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, "$1[REDACTED_TOKEN]"],
    // Common API keys (OpenAI sk-..., GitHub ghp_..., AWS AKIA...)
    [/\b(sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/g, "[REDACTED_API_KEY]"],
    // Customer email addresses
    [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]"],
  ];

  let out = input;
  for (const [regex, placeholder] of rules) {
    out = out.replace(regex, (...args) => {
      count += 1;
      if (placeholder.startsWith("$1") && typeof args[1] === "string") {
        return `${args[1]}[REDACTED_TOKEN]`;
      }
      return placeholder;
    });
  }
  return { redacted: out, replacements: count };
}

/**
 * 2. CHECK A SWAGGER / OPENAPI FILE:
 * Parses an OpenAPI JSON string, counts all routes, and spots routes missing an operationId.
 */
export function inspectOpenApiSpec(rawJson: string): OpenApiAuditResult {
  const spec = JSON.parse(rawJson) as Record<string, unknown>;
  const openapiVersion = String(spec.openapi ?? spec.swagger ?? "unknown");
  const info = (spec.info ?? {}) as Record<string, unknown>;
  const paths = (spec.paths ?? {}) as Record<string, Record<string, unknown>>;
  const components = (spec.components ?? {}) as Record<string, unknown>;
  const schemesObj = (components.securitySchemes ?? spec.securityDefinitions ?? {}) as Record<string, unknown>;

  const httpMethods = new Set(["get", "post", "put", "patch", "delete", "options", "head"]);
  let operationCount = 0;
  const missingOperationIds: string[] = [];

  for (const [route, item] of Object.entries(paths)) {
    if (!item || typeof item !== "object") continue;
    for (const [method, operation] of Object.entries(item)) {
      if (!httpMethods.has(method.toLowerCase())) continue;
      operationCount += 1;
      const opObj = (operation ?? {}) as Record<string, unknown>;
      if (!opObj.operationId) {
        missingOperationIds.push(`${method.toUpperCase()} ${route}`);
      }
    }
  }

  return {
    title: String(info.title ?? "Untitled API"),
    version: String(info.version ?? "0.0.0"),
    openapiVersion,
    endpointCount: Object.keys(paths).length,
    operationCount,
    missingOperationIds,
    securitySchemes: Object.keys(schemesObj),
  };
}

/**
 * 3. CHECK THAT A URL IS PUBLIC & HTTPS BEFORE PINGING IT:
 * Prevents the tool from touching localhost or internal company IP addresses.
 */
export function isSafePublicUrl(rawUrl: string, allowHttp = false): { ok: boolean; reason?: string; parsed?: URL } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "Invalid URL syntax" };
  }
  const allowedProtocols = allowHttp ? ["https:", "http:"] : ["https:"];
  if (!allowedProtocols.includes(parsed.protocol)) {
    return { ok: false, reason: `Disallowed protocol: ${parsed.protocol}` };
  }
  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_HOST_RE.test(host) || host.endsWith(".local") || host.endsWith(".internal")) {
    return { ok: false, reason: `Blocked internal/private host: ${host}` };
  }
  return { ok: true, parsed };
}
