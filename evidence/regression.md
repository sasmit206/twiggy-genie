# First integration failure · 2026-12-27 UTC

Local Vitest + PostgreSQL, no provider calls. The external client suite and the browser suite had passed. First integration suite run had 10 passes and 5 failures. Sanitized trace excerpt from the first failure

```
tests/system.test.ts > enforces origin, CSRF, expiry, logout and eval scope
TypeError: Failed to parse URL from //api/eval/token
Serialized Error: { code: 'ERR_INVALID_URL', input: '//api/eval/token' }
tests/system.test.ts > Genie over HTTP > blocks premature model writes, verifies delegated Hinglish choices
TypeError: Invalid URL
  at connect (src/client.ts)
```

Vitest sets BASE_URL to the Vite path "/" by default. That truthy path replaced the HTTP origin. Four controller or SDK checks also failed before their intended assertions. The helper now treats "/" like an absent base, parses an absolute URL and uses its origin. A regression checks the default and a custom origin. See the rerun in checks.md. This is a harness failure, not an official live evaluation.

## Follow-up on a separate port

With the isolated service on 3001 and the original on 3000, the first fallback targeted port 3000 even when the shell supplied 3001. The service rejected credentials from the separate database. The clean copy had 12 passes and 6 failures, including the following redacted SDK result.

```
HTTP 401 AUTH · Session expired or invalid.
```

The Vitest configuration now captures the shell URL before Vite defines its asset path. The isolated rerun passed 18/18 including the new stale-ticket test, followed by all 15 contract scenarios and two Chrome tests. Later additions brought the original local suite to 20 integration and three browser checks.

## Live Groq follow-up

[Case 1](first-live-failure.json) returned zero matches even though eligible records existed. The redacted trace omits raw search text. Regression tests exercise how generic meal words can narrow the search incorrectly. We simplified the proposed tool arguments, normalized the catalog terms and retained the controller's diet, allergen, time and budget checks. The rerun found five matches and previewed D1815 for ₹272. Placement followed a separate approval.

Case 30 still failed on the first retry. Separating allergy clauses from dish keywords preserved explicit dish names and returned nine matches on the next run. See [all attempts](results.md).
