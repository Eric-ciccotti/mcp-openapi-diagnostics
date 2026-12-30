/**
 * The 3 plain TypeScript helper functions of this project.
 * Written cleanly with everyday JavaScript / TypeScript so anyone can read it in 30 seconds:
 *   1. redactLogSnippet()   -> hides emails and secret tokens in an error log
 *   2. inspectOpenApiSpec() -> reads an OpenAPI / Swagger JSON file and checks its routes
 *   3. isSafePublicUrl()    -> blocks localhost and private company IP addresses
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

// simple shape of an OpenAPI / Swagger JSON file
interface SimpleOpenApiDoc {
  openapi?: string;
  swagger?: string;
  info?: { title?: string; version?: string };
  paths?: {
    [route: string]: {
      [method: string]: { operationId?: string; summary?: string };
    };
  };
  components?: { securitySchemes?: { [name: string]: object } };
  securityDefinitions?: { [name: string]: object };
}

const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "options", "head"];

const PRIVATE_IP_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|\[?fc[0-9a-f]{2}:.*|\[?fe80:.*)$/i;

/**
 * 1. CLEAN LOGS BEFORE AI:
 * Replaces tokens, API keys, JWTs, and emails with [REDACTED_...] before pasting a log into an AI.
 */
export function redactLogSnippet(input: string): { redacted: string; replacements: number } {
  let count = 0;
  let text = input;

  // 1) JWT tokens (three base64 blocks separated by dots: eyJ...)
  text = text.replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, () => {
    count++;
    return "[REDACTED_JWT]";
  });

  // 2) Authorization: Bearer <secret>
  text = text.replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, (_match, prefix: string) => {
    count++;
    return prefix + "[REDACTED_TOKEN]";
  });

  // 3) Common API keys (sk-..., ghp_..., AKIA...)
  text = text.replace(/\b(sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/g, () => {
    count++;
    return "[REDACTED_API_KEY]";
  });

  // 4) Customer email addresses
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
    count++;
    return "[REDACTED_EMAIL]";
  });

  return { redacted: text, replacements: count };
}

/**
 * 2. CHECK A SWAGGER / OPENAPI FILE:
 * Counts routes and lists any action where the developer forgot to set an "operationId" name.
 */
export function inspectOpenApiSpec(rawJson: string): OpenApiAuditResult {
  const spec: SimpleOpenApiDoc = JSON.parse(rawJson);
  const paths = spec.paths || {};
  const schemes = (spec.components && spec.components.securitySchemes) || spec.securityDefinitions || {};

  let operationCount = 0;
  const missingOperationIds: string[] = [];

  for (const route of Object.keys(paths)) {
    const methodsOnRoute = paths[route] || {};

    for (const method of Object.keys(methodsOnRoute)) {
      if (!HTTP_METHODS.includes(method.toLowerCase())) continue;

      operationCount++;
      const details = methodsOnRoute[method] || {};
      if (!details.operationId) {
        missingOperationIds.push(method.toUpperCase() + " " + route);
      }
    }
  }

  return {
    title: (spec.info && spec.info.title) || "Untitled API",
    version: (spec.info && spec.info.version) || "0.0.0",
    openapiVersion: spec.openapi || spec.swagger || "unknown",
    endpointCount: Object.keys(paths).length,
    operationCount,
    missingOperationIds,
    securitySchemes: Object.keys(schemes),
  };
}

/**
 * 3. CHECK THAT A URL IS PUBLIC & HTTPS BEFORE PINGING IT:
 * Prevents pinging localhost or internal company IP addresses.
 */
export function isSafePublicUrl(rawUrl: string, allowHttp = false): { ok: boolean; reason?: string; parsed?: URL } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "Invalid URL syntax" };
  }

  const allowed = allowHttp ? ["https:", "http:"] : ["https:"];
  if (!allowed.includes(parsed.protocol)) {
    return { ok: false, reason: "Disallowed protocol: " + parsed.protocol };
  }

  const host = parsed.hostname.toLowerCase();
  if (PRIVATE_IP_REGEX.test(host) || host.endsWith(".local") || host.endsWith(".internal")) {
    return { ok: false, reason: "Blocked internal/private host: " + host };
  }

  return { ok: true, parsed };
}
