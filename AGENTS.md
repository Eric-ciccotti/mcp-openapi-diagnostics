# Agent Rules

1. Keep the code small, readable, and dependency-free.
2. `probe_http_endpoint` is strictly read-only (`GET` / `HEAD`) and must block `localhost` and private network IPs.
3. Always mask tokens, keys, and emails with `redact_log_snippet` before sending production logs to an LLM.
4. Run `npm test` after any change.
