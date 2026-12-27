# Evidence by rubric row

The weights are from the brief. No score is claimed. Run the commands from the project root after [setup](README.md), using a dedicated database and the demo clock.

| Area | Implementation | Runnable proof | Current status and gap |
|---|---|---|---|
| Auth and model · 10 | [auth](src/auth.ts), [schema](migrations/0000_init.sql), [routes](src/server.ts) | `npm run migrate && npm run seed && npm test` | Local accounts, sessions, CSRF, scopes, expiry, profile and isolation checked. HTTPS signup and login verified on Vercel. |
| Commerce · 15 | [commerce](src/commerce.ts), [limits](src/limits.ts), [import](scripts/data.ts) | `npm test && npm run contract` | Combined filters, inclusive ETA, swaps, closed state, invalid quantities, totals, lifecycle and parallel checkout checked locally. |
| MCP · 20 | [server](src/mcp.ts), [client](src/client.ts), [schemas](src/schema.ts) | `BASE_URL=http://127.0.0.1:3000 npm run contract` | [15/15 local scenarios](evidence/contract.md). [15/15 on Vercel](evidence/contract-remote.md). Unseen tasks pending. |
| Agent · 20 | [controller](src/agent.ts), [provider](src/provider.ts), [chat](src/chat.ts) | `npm test`, then `npm run eval` with key | Real SDK and deterministic controller exercised. Groq tool selection exercised locally and on Vercel. |
| Guardrails · 15 | [policy](src/policy.ts), [checkout](src/commerce.ts), [tests](tests/system.test.ts) | `npm test && npm run contract` | Race, TTL, two-step approval, foreign credentials, injection, diet, allergy, closure, prices and budget tested. Language coverage is bounded. |
| Evals · 10 | [harness](scripts/eval.ts), [scorer](scripts/score.ts) | `npm run eval` or `npm run eval -- --subset` | [34/40 latest strict results](evidence/results.md) after focused reruns. [Failure comparison](evidence/regression.md). |
| Engineering · 10 | [build](Dockerfile), [CI](.github/workflows/check.yml), [Render](render.yaml), [architecture](ARCHITECTURE.md) | `npm ci && npm run lint && npm run build`, then [checks](evidence/checks.md) | Clean local copy passed. Docker daemon stopped. [Vercel](https://twiggy-genie-eight-smoky.vercel.app) and [CI](https://github.com/sasmit206/twiggy-genie/actions/runs/52151211429) verified. The repository was created after the Round 2 announcement. |
| Bonus · up to 30 | [Hinglish](src/policy.ts), [web](web/main.tsx), [memory](src/chat.ts) | `npm test && npm run browser` | Local Hinglish edits, negative and positive consent, opt-in memory tested. Live bilingual recommendations unverified. Time-of-day deferred. |
