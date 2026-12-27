# Local verification · 2026-12-27 UTC

macOS arm64, Node 22.13.0, npm 10.9.2, local PostgreSQL 17 (embedded-postgres 17.0.0-beta.14), TypeScript SDK 1.32.3, headless Chrome. All orders simulated. No live provider calls.

| Run | Observation |
|---|---|
| Initial import | Migrate and seed twice succeeded. Both seeds validated 120 restaurants and 3,000 dishes. |
| Official download | A clean directory downloaded the v1 ZIP, verified its SHA-256 and parsed 3,000 dishes. |
| Separate SDK smoke | Discovered eight tools. R001, D0011, ₹343, PLACED. |
| Clean temporary copy on port 3001 | npm ci installed 189 packages. Lint, typecheck, production build, migration, seed and readiness passed against a separate database. 18/18 Vitest, 15/15 SDK and 2/2 Playwright passed at this stage. |
| Expanded local suite on port 3000 | npm run lint and npm run build passed. npm test passed 20/20, including scorer negatives and unavailable requests. |
| Current external client | npm run contract passed 15/15. See [the generated table](contract.md). |
| Current browser suite | npm run browser passed 3/3 in 22.4 seconds. Signup, login, decline, confirmation, reconnect, memory, mobile Hinglish, profile pin, budget and approval invalidation. |
| Live evaluation | [40 skipped](skipped.jsonl). No model credentials. No strict success rate, latency, token or cost measurement. |

[First failure and diagnosis](regression.md). The simulated controller tests inject tool proposals and exercise a real SDK transport. The public server, Inspector UI, hosted CI, Docker image, live provider quality and competition eligibility were not verified.

## Groq configuration follow-up

After switching chat and evaluations to Groq, the build, formatting check and 24/24 Vitest checks passed. Four provider checks cover the mocked Groq request and response, blank credentials, error redaction and local key reload. No real key was used. The 40-case evaluation was rerun in no-key mode and remains unmeasured.

## Final live checks

The earlier no-key reports document setup. [All 40 cases subsequently ran with Groq](results.md). Local tests passed 26/26 and browser checks passed 3/3. [GitHub CI passed](https://github.com/sasmit206/twiggy-genie/actions/runs/52151211429). Vercel served a fresh signup, streaming chat, a live Groq search and [15/15 external SDK scenarios](contract-remote.md).
