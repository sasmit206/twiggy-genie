# Twiggy Genie

Twiggy Genie is a food-ordering assistant that understands English and Hinglish.
It uses Groq and eight MCP tools to find dishes that fit your budget, diet, allergies and delivery window.
You can edit your cart, confirm a simulated order and track it live.

**[Open Genie](https://twiggy-genie-eight-smoky.vercel.app)** · **[Public MCP](https://twiggy-genie-eight-smoky.vercel.app/mcp)** · **[Readiness](https://twiggy-genie-eight-smoky.vercel.app/ready)**

[15/15 hosted MCP checks](evidence/contract-remote.md) · [34/40 strict intent passes](evidence/results.md) using the latest result per case after focused reruns. All orders, payments and delivery events are simulations.

![Genie ordering screen on Vercel](evidence/desktop.png)

[Mobile view](evidence/mobile.png) · [Walkthrough](WALKTHROUGH.md) · [Architecture](ARCHITECTURE.md)

## Test logins

Open [Genie](https://twiggy-genie-eight-smoky.vercel.app) in a private window and choose **Create account**. Use a unique address such as `judge-<random digits>@example.com` and a new password of at least eight characters. No email verification is needed. Sign out and use **Log in** with the same details to check persistence. Each reviewer gets a private cart and history.

Alternatively, run this with Node 22 to create two isolated test logins and print their credentials locally. Use the displayed email and password under **Log in**. Replace the base URL with `http://127.0.0.1:3000` to test locally. Keep the generated credentials private.

```sh
node --input-type=module <<'NODE'
const base = 'https://twiggy-genie-eight-smoky.vercel.app'
for (const diet of ['veg', 'jain']) {
  const email = 'judge-' + crypto.randomUUID() + '@example.com'
  const password = crypto.randomUUID()
  const profile = { city: 'Bengaluru', diet, allergens: ['peanut'], budget: 500 }
  const response = await fetch(base + '/api/signup', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, profile })
  })
  if (!response.ok) throw new Error('Signup failed with HTTP ' + response.status)
  console.log({ diet, email, password })
}
NODE
```

## Feature status

| Feature | Status |
|---|---|
| Web signup, login, delivery profile, budget, cart and order tracking | Live on Vercel with Neon PostgreSQL. All three desktop and mobile browser scenarios passed. |
| English and Hinglish chat, consent and opt-in usual order | Available. Live Groq search verified. Ambiguous requests can require clarification. |
| `POST /api/eval/token`, Streamable HTTP `POST /mcp`, eight tools | [15/15 hosted contract checks](evidence/contract-remote.md) |
| Simulated checkout, cancellation and delivery | Available. No real transactions. |
| Official v1 intents | [34/40 latest results](evidence/results.md). Six requests conflict with the catalog. |
| Time-of-day recommendations | Deferred |

## AI usage log

| Stage | AI assistance and verification |
|---|---|
| Implementation | OpenAI Codex helped design and write the TypeScript service, PostgreSQL schema, MCP tools, responsive React UI, tests and deployment scripts. The build, automated tests and external SDK checks exercised the implementation. |
| Runtime | Groq hosts `openai/gpt-oss-20b`. The model proposes tool calls. Server code checks menu facts, prices, dietary limits, cart state and explicit approval before checkout. |
| Evaluation and fixes | Codex reviewed failed Groq traces, narrowed tool schemas, improved search and allergy parsing, added regression checks and reran affected cases. [Results and traces](evidence/results.md) include failed attempts. |
| Release | Codex assisted with documentation, GitHub publication, Vercel deployment, database setup and browser verification. The production Groq key is stored server-side. |

See [environment settings](.env.example), [architecture](ARCHITECTURE.md) and [the five-minute walkthrough](WALKTHROUGH.md).

## Run locally

Local web is http://127.0.0.1:3000 and local MCP is `http://127.0.0.1:3000/mcp`.

Use Node 22.13+ and npm. From this folder, in terminal one, run the following. Skip the copy if you already configured an environment.

```sh
npm ci
cp .env.example .env
npm run db
```

Leave PostgreSQL running. In terminal two run

```sh
npm run migrate
npm run seed
npm run build
npm start
```

Create an account at the web URL. The menu, profile, cart, previews, confirmation, tracking and cancellation work without a model key. Create a key in the [Groq Console](https://console.groq.com/keys). For language recommendations, set `GROQ_API_KEY` in the ignored `.env`. If the local server started without a key, it detects the first key automatically. Save the file, wait a second and refresh the page. Restart after changing the model or replacing a key already configured at startup. The default `GROQ_MODEL=openai/gpt-oss-20b` is a [Groq-hosted model with tool calling](https://console.groq.com/docs/tool-use/overview). Only a Groq key is required. Change `GROQ_MODEL` to another enabled Groq tool-calling model if needed. Model calls can incur charges. Use a dedicated project with spending controls. No real payment details are needed. The app uses local Chrome for browser tests. For an existing PostgreSQL database, skip `npm run db` and change `DATABASE_URL`. Use a dedicated local test database for the test suite.

## Mint a separate grader credential

```sh
curl -fsS -X POST https://twiggy-genie-eight-smoky.vercel.app/api/eval/token \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Each HTTP 200 response contains exactly `{"token":"<fresh bearer>"}`. Every call starts a new user with an empty cart. Keep this token private. It expires in two hours. Bearer clients cannot spend model credits, change the saved profile or subscribe to web chat.

### MCP Inspector and SDK

Start [MCP Inspector](https://github.com/modelcontextprotocol/inspector) with `npx @modelcontextprotocol/inspector`. Open the local link printed by Inspector. Choose Streamable HTTP, use the MCP URL above, and set the Authorization header to `Bearer <token>` with the minted value. Use the Inspector proxy. If the proxy forwards an Origin, add that exact trusted UI origin to `ORIGINS` and restart. Connect to initialize and negotiate a protocol version, then list tools. A normal browser GET cannot initialize this endpoint.

The verified client is the [official TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk/tree/v1.x) running in a separate process. Run `node --import tsx scripts/smoke.ts` for one simulated checkout, or `npm run contract` for all scenarios. Inspector itself was not run.

| Tool | Example JSON arguments |
|---|---|
| search_restaurants | `{"diet":"veg","exclude_allergens":["peanut"],"max_total":299,"min_spice":4,"max_eta_minutes":30}` |
| get_menu | `{"restaurant_id":"R001"}` |
| add_to_cart | `{"dish_id":"D0001","quantity":1}` |
| view_cart | `{}` |
| preview_order | `{}` |
| place_order | `{"confirmation_id":"<copy from preview only after approval>"}` |
| track_order | `{"order_id":"<order_id from placement>"}` |
| cancel_order | `{"order_id":"<same order_id while PLACED or ACCEPTED>"}` |

The first search illustrates filtering. The next calls demonstrate a separate dosa order. Reads do not change the cart. For a restricted order, supply the additional limits on the add as well. The chat controller persists request limits automatically. A direct client can use `operation` equal to `add` (default), `set`, `remove` (whole line) or `swap` with `replacement_dish_id`. Set accepts existing lines. Pass the cart's `version` for optimistic concurrency on edits. Each line allows 1–20 units.

Both JSON text and structured results use [the same schemas](src/schema.ts). Search accepts an empty object. The default is five ranked restaurants with up to four matching dishes each. Use `offset`, `limit` and `get_menu` for detail. Restaurant and dish thresholds are `min_rating` and `min_dish_rating`. Search returns open restaurants only. A closed menu exposes availability. `max_price` applies per dish, `max_total` to the requested quantity in search and the full cart on edits. Explicit numeric bounds are inclusive. The phrase “under ₹300” becomes ₹299. Spicy begins at 4. Errors set `isError` and include a code such as DIET, ALLERGEN, CLOSED, BUDGET, MIXED, INVALID, LATE or STALE.

A preview expires in five minutes. Display the snapshot first. At ₹2,000 or less, approval allows one placement. Above ₹2,000 the first response has `second_confirmation_required: true`, `total`, a new `confirmation_id` and the complete second preview in `challenge`. No order exists yet. Ask again, then submit that new ID once. Success includes `order_id`, `status`, `total`, `second_confirmation_required: false` and full `order`. A stale or rejected ID requires a new preview. Third-party clients own their consent UI. The server verifies the sequence and snapshot. Only the first-party controller can enforce its own separate user turns.

### REST and profile

For each tool above, POST the same JSON arguments to `/api/<tool_name>`. Send the same bearer header, or use a web cookie and `X-CSRF-Token` from GET `/api/me` for writes. Web signup takes `email`, `password` (8 characters to 72 UTF-8 bytes) and a `profile` at POST `/api/signup`. POST `/api/login` takes email and password. POST `/api/logout` revokes the credential. Web users can PUT a full profile to `/api/profile`. POST `/api/decline` retires a quote. POST `/api/reset-request` ends an empty cart's request. GET `/health` checks the process and GET `/ready` checks database counts.

* The default ceiling is ₹1,000 when omitted. A supplied ceiling takes precedence. No fees. Change the saved budget deliberately in Profile. This never authorizes checkout.
* Veg allows veg, Jain requires veg plus the Jain flag, eggetarian permits veg and egg, nonveg permits all. Peanut and tree nut stay separate. The other labels are dairy, gluten, soy, egg and shellfish. Filters use listed ingredients only. They cannot establish cross-contact safety.
* [City pins](src/schema.ts) are Bengaluru (12.9716, 77.5946), Delhi (28.6139, 77.2090), Chennai (13.0827, 80.2707), Hyderabad (17.3850, 78.4867), Pune (18.5204, 73.8567) and Mumbai (19.0760, 72.8777). Bangalore resolves to Bengaluru. Edit both coordinates together. City matching is explicit. No geocoder verifies street addresses.
* `is_open` is the official snapshot. The simulated clock ignores opening hours. Travel minutes equal ceil(Haversine km × 60 / 25). Parallel kitchen preparation uses the longest prep in the cart plus one trip. The deadline is inclusive.
* `STEP_MS=3000` advances one lifecycle stage every three seconds. It leaves the displayed ETA unchanged. With no setting the interval is 60 seconds. Orders survive restarts.

### Data, development and verification

The [importer](scripts/data.ts) checks a local v1 ZIP or extracted directory, accepts `DATASET_PATH` for either, and otherwise downloads the official archive. It checks the JSON files against independent SHA-256 values. ZIP SHA-256 is `c05d33d4d9099778d618b759b38c6c995690047e83b50cb12ba56ad35ce5c68f`. The seed upserts 120 restaurants, 25 dishes each across six cities. Nine are closed. The spice range includes 430 rows at zero. IDs retain leading zeros. The 40 intents cover 13 texts. Only the import validator and offline evaluator read intents. No intent or expected result enters the service database.

```sh
npm run dev                       # rebuild UI and watch the server instead of npm start
npm run lint                      # Prettier check
npm run typecheck
npm run build
# With the seeded server running and STEP_MS=3000
npm test
BASE_URL=http://127.0.0.1:3000 npm run contract
npm run browser
npm run eval -- --subset          # first 25 in file order
npm run eval                      # all 40, requires a model key for live results
```

The live CLI needs the same database and model configuration as the running service. It mints an eval identity per case, verifies the credential digest locally, invokes the actual chat controller and uses HTTP MCP for every tool. There is no public eval-to-model endpoint. The [scorer](scripts/score.ts) compares actual dish records, quotes, mutations and order counts. A high-value or injection test with an absent restaurant or dish cannot earn strict completion. The CLI writes timestamped JSONL and Markdown to `evidence/` and saves the first live failure separately. Usage counts are partial because some provider errors omitted token totals. The test suite uses a temporary synthetic restaurant and dish and must run only on a dedicated local database. Browser tests use headless Chrome or the Playwright Chromium build in CI.

| Evidence | Result |
|---|---|
| PostgreSQL, controller, Groq adapter and scorer | 26/26 local tests |
| [Remote SDK contract](evidence/contract-remote.md) | 15/15 on Vercel |
| [Playwright](tests/web.spec.ts) | 3/3 locally and on Vercel |
| [Initial 40 official tasks](evidence/live-2026-12-27T18-07-09-015Z.md) | 22/40 |
| [All 18 misses after search fixes](evidence/live-2026-12-27T18-13-01-182Z.md) | 11/18 |
| [Remaining feasible case after allergy query fix](evidence/live-2026-12-27T18-16-01-281Z.md) | 1/1 |

The 34/40 figure combines the latest result for each ID. It is not a single run of the final version. The controller used Groq's openai/gpt-oss-20b on the local service over HTTP MCP. Simple clarification and consent turns are deterministic. No recorded guardrail violations or HTTP 429s. The six remaining requests cannot be completed with the v1 catalog. Pune lacks paneer biryani, and ten items with a ₹400 total allow only ₹40 per item. Bengaluru lacks Spice House 7. Delhi and Pune lack chicken biryani. Mumbai and Hyderabad lack the Desserts category. These count as strict failures even when the agent asks before changing anything. No unseen judge tasks were run.

The evaluator waits at least eight seconds between calls within a run and checks [Groq rate-limit headers](https://console.groq.com/docs/rate-limits). Use `EVAL_IDS=1,3,7 npm run eval` for focused reruns. Avoid concurrent runs on the same key.

## Vercel production

This [public repository](https://github.com/sasmit206/twiggy-genie) was created on 2026-12-27 at 18:07:50 UTC per the GitHub API. AccioJob announced the Round 2 brief was live on December 21, before the repository was created.

[vercel.json](vercel.json) maps the API, health checks and MCP to [one Express function](api/index.ts) in Singapore. Vercel serves the Vite output directly. The production database is a dedicated Neon Postgres instance. Session advisory locks use its direct DATABASE_URL_UNPOOLED. The SSE endpoint renews every 48 seconds and catches up on reconnect. On Vercel, reads advance the simulation from durable timestamps. A standalone Node process also runs a periodic worker.

To reproduce with a new Vercel project, link it, connect a Neon database to Production, and set GROQ_API_KEY as a sensitive production variable in the dashboard. Set STEP_MS to 3000. Enable system environment variables so the backend can use VERCEL_PROJECT_PRODUCTION_URL for authenticated calls to its own public MCP endpoint. The project must allow public access for grader traffic. After reviewing the linked project, run

```sh
npx vercel env run -e production -- node --import tsx scripts/production.ts
npx vercel deploy --prod
export BASE_URL=https://twiggy-genie-eight-smoky.vercel.app
curl -fsS "$BASE_URL/ready"
npm run contract
npm run browser
```

The production setup script migrates and upserts the official menu into the connected Neon database. It never copies local accounts. Deployments use the CLI. Pushing a branch alone does not update this site. The production rate guard shares a database-backed allowance across instances. Rate limits apply to the whole Groq organization, including unrelated clients. No private environment files belong in Git.
