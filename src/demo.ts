/**
 * Visual 5-second demo you can run in your terminal with: npm run demo
 */
import { inspectOpenApiSpec, isSafePublicUrl, redactLogSnippet } from "./diagnostics.ts";

console.log("=== 1. HIDE SECRETS IN ERROR LOGS BEFORE SENDING TO AI ===");
const rawLog =
  "2026-12-30 ERROR Customer marie.dupont@gmail.com failed payment (Auth: Bearer secret_live_token_987654321, Key: sk-proj_abcdef1234567890)";
const cleaned = redactLogSnippet(rawLog);
console.log("BEFORE :", rawLog);
console.log("AFTER  :", cleaned.redacted);
console.log(`(${cleaned.replacements} sensitive items masked)\n`);

console.log("=== 2. CHECK A SWAGGER / OPENAPI DOCUMENTATION FILE ===");
const sampleSwagger = JSON.stringify({
  openapi: "3.0.3",
  info: { title: "Shop Orders API", version: "1.0.0" },
  components: { securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } } },
  paths: {
    "/orders": {
      get: { operationId: "listOrders" },
      post: {}, // <- missing operationId!
    },
  },
});
console.log("RESULT :", inspectOpenApiSpec(sampleSwagger), "\n");

console.log("=== 3. SAFETY CHECK BEFORE PINGING A URL ===");
console.log("https://api.github.com     ->", isSafePublicUrl("https://api.github.com").ok ? "ALLOWED (public HTTPS)" : "BLOCKED");
console.log("https://127.0.0.1/admin    ->", isSafePublicUrl("https://127.0.0.1/admin").reason);
