# Implementation checklist

See [runnable checks by rubric](RUBRIC.md) and [evidence](evidence/checks.md).

- [x] Validate v1 and checksum. Import twice and verify clean download.
- [x] Auth and storage, shared commerce and lifecycle in PostgreSQL.
- [x] Eight tools, separate client smoke test and 15 black-box checks.
- [x] Guardrails, concurrent confirmation, profile changes, expiry and high totals.
- [x] MCP controller, provider adapter, English and Hinglish policy tests.
- [x] Responsive web ordering, status stream, opt-in memory and Chrome checks.
- [x] Evaluator and scorer, explicit skipped report, saved regression.
- [x] Clean local copy, CI configuration, Dockerfile, deployment handoff and walkthrough.
- [ ] Run live cases with a configured provider and retain failure comparison if needed.
- [ ] After publication authorization, verify unlock time and GitHub creation time, run hosted CI and deploy. Retest HTTPS, streaming and contract from an external client.
- [ ] Consider time-of-day suggestions after core checks pass.
