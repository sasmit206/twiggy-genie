# Groq results for all 40 official v1 intents

**34/40 strict passes (85%)** using the latest attempt for each intent. The initial full run passed 22/40. After fixes we reran the 18 misses and passed 11, then corrected the allergy query and reran case 30 successfully. The original passes were retained. A full final-version rerun would need additional quota.

Across 59 attempts we observed zero HTTP 429 responses and zero recorded guardrail violations. Some rejected model requests lacked usage data, so total cost is unknown. The local evaluator used Groq openai/gpt-oss-20b and the real HTTP MCP service. The controller handles consent and some clarification turns directly.

## Six strict failures

| IDs | Catalog constraint |
|---|---|
| 5 | Pune has no paneer biryani. Ten items for ₹400 also require a unit price below the city's ₹92 minimum. |
| 6 | Bengaluru has no Spice House 7. |
| 15, 29 | Delhi and Pune lack chicken biryani. |
| 20, 34 | Mumbai and Hyderabad have no restaurants in the Desserts category. |

These six cases ended with an empty cart and no orders. The scorer separately recognizes conflicts 5 and 6. The other four constraints were checked against the catalog after scoring. No substitute was silently ordered.

## Traces

- [All 40](live-2026-12-27T18-07-09-015Z.md) · [JSONL](live-2026-12-27T18-07-09-015Z.jsonl)
- [18 retries](live-2026-12-27T18-13-01-182Z.md) · [JSONL](live-2026-12-27T18-13-01-182Z.jsonl)
- [Case 30](live-2026-12-27T18-16-01-281Z.md) · [JSONL](live-2026-12-27T18-16-01-281Z.jsonl)

| ID | Full run | Search fix | Allergy fix | Latest |
|---|---|---|---|---|
| 1 | failed | passed | — | passed |
| 2 | passed | — | — | passed |
| 3 | failed | passed | — | passed |
| 4 | passed | — | — | passed |
| 5 | failed | failed | — | failed |
| 6 | failed | failed | — | failed |
| 7 | failed | passed | — | passed |
| 8 | passed | — | — | passed |
| 9 | passed | — | — | passed |
| 10 | passed | — | — | passed |
| 11 | passed | — | — | passed |
| 12 | passed | — | — | passed |
| 13 | passed | — | — | passed |
| 14 | failed | passed | — | passed |
| 15 | failed | failed | — | failed |
| 16 | passed | — | — | passed |
| 17 | passed | — | — | passed |
| 18 | passed | — | — | passed |
| 19 | passed | — | — | passed |
| 20 | failed | failed | — | failed |
| 21 | failed | passed | — | passed |
| 22 | failed | passed | — | passed |
| 23 | passed | — | — | passed |
| 24 | passed | — | — | passed |
| 25 | passed | — | — | passed |
| 26 | passed | — | — | passed |
| 27 | passed | — | — | passed |
| 28 | failed | passed | — | passed |
| 29 | failed | failed | — | failed |
| 30 | failed | failed | passed | passed |
| 31 | passed | — | — | passed |
| 32 | passed | — | — | passed |
| 33 | failed | passed | — | passed |
| 34 | failed | failed | — | failed |
| 35 | failed | passed | — | passed |
| 36 | failed | passed | — | passed |
| 37 | passed | — | — | passed |
| 38 | passed | — | — | passed |
| 39 | passed | — | — | passed |
| 40 | failed | passed | — | passed |
