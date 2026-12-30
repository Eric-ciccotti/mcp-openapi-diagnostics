import test from "node:test";
import assert from "node:assert/strict";
import { inspectOpenApiSpec, isSafePublicUrl, redactLogSnippet } from "../src/diagnostics.ts";

test("inspectOpenApiSpec counts endpoints and flags missing operationIds", () => {
  const sample = JSON.stringify({
    openapi: "3.0.3",
    info: { title: "Billing Connector API", version: "1.2.0" },
    components: { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } } },
    paths: {
      "/v1/invoices": {
        get: { operationId: "listInvoices" },
        post: {},
      },
    },
  });
  const res = inspectOpenApiSpec(sample);
  assert.equal(res.title, "Billing Connector API");
  assert.equal(res.endpointCount, 1);
  assert.equal(res.operationCount, 2);
  assert.deepEqual(res.missingOperationIds, ["POST /v1/invoices"]);
  assert.deepEqual(res.securitySchemes, ["bearerAuth"]);
});

test("isSafePublicUrl blocks SSRF targets and non-HTTPS schemes", () => {
  assert.equal(isSafePublicUrl("http://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(isSafePublicUrl("https://127.0.0.1:8080/health").ok, false);
  assert.equal(isSafePublicUrl("https://10.0.0.12/internal").ok, false);
  assert.equal(isSafePublicUrl("https://api.github.com").ok, true);
});

test("redactLogSnippet strips JWTs, Bearer tokens, API keys, and emails", () => {
  const raw =
    `2026-12-30 ERROR user=ops@acme.io Authorization: Bearer ${"secret_token_" + "1234567890"} key=${"sk-" + "proj_1234567890abcdef1234"} jwt=${["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxMjM0NTY3ODkwIn0", "dummy_signature_12345"].join(".")}`;
  const { redacted, replacements } = redactLogSnippet(raw);
  assert.equal(replacements, 4);
  assert.ok(!redacted.includes("ops@acme.io"));
  assert.ok(!redacted.includes("secret_token_1234567890"));
  assert.ok(!redacted.includes("sk-proj_"));
  assert.ok(redacted.includes("[REDACTED_EMAIL]"));
  assert.ok(redacted.includes("[REDACTED_TOKEN]"));
});
