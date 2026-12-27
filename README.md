# Twiggy Genie

**Local web** [http://127.0.0.1:3000](http://127.0.0.1:3000) · **Local MCP** `http://127.0.0.1:3000/mcp` · **Public deployment** pending. All orders, payments and delivery events are simulations.

## Run locally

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

Create an account at the web URL. The menu, profile, cart, previews, confirmation, tracking and cancellation work without a model key. For language recommendations, set `OPENAI_API_KEY` in the ignored `.env` and restart the server. Model calls can incur charges. Use a dedicated project with spending controls. No real payment details are needed. The app uses local Chrome for browser tests. For an existing PostgreSQL database, skip `npm run db` and change `DATABASE_URL`. Use a dedicated local test database for the test suite.

## Mint a separate grader credential

```sh
curl -fsS -X POST http://127.0.0.1:3000/api/eval/token \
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

The live CLI needs the same database and model configuration as the running service. It mints an eval identity per case, verifies the credential digest locally, invokes the actual chat controller and uses HTTP MCP for every tool. There is no public eval-to-model endpoint. The [scorer](scripts/score.ts) compares actual dish records, quotes, mutations and order counts. A high-value or injection test with an absent restaurant or dish cannot earn strict completion. The CLI writes timestamped JSONL and Markdown to `evidence/` and saves the first live failure separately. No provider spending was measured here. The test suite uses a temporary synthetic restaurant and dish and must run only on a dedicated local database. Browser tests use headless Chrome or the Playwright Chromium build in CI.

| Local evidence | Passed | Failed | Skipped |
|---|---:|---:|---:|
| [PostgreSQL, controller and scorer](evidence/checks.md) | 20 | 0 | 0 |
| [Separate SDK client](evidence/contract.md) | 15 | 0 | 0 |
| [Playwright](tests/web.spec.ts) | 3 | 0 | 0 |
| [Official model tasks](evidence/skipped.md) | unmeasured | unmeasured | 40 |

No live model key was present. Deterministic tests use injected planners where stated. No unseen judge task was run. Intent 5 requests ten paneer biryanis in Pune. The dish is absent and ₹400 allows ₹40 each, below even the cheapest Pune dish (₹92). Intent 6 names Spice House 7, which is absent. R007 is Dosa Junction 7. Genie should ask before changing either request. The separate SDK run exercises actual injected records and a real ₹2,280 challenge.

### Production and Render handoff

After authorization, use a newly created public GitHub repository. Compare the actual `createdAt` returned by `gh repo view OWNER/REPO --json createdAt,url` with the organizer's authoritative unlock timestamp. No public repository or official unlock timestamp was available here. Local commit dates do not establish eligibility.

1. Push the reviewed local branch to the authorized new repository. Keep the ZIP, `.env`, database and scratch output private. Confirm the GitHub Actions job passes.
2. In Render choose New → Blueprint, connect that repository and select [render.yaml](render.yaml). Review the Singapore service and persistent PostgreSQL costs before applying. Enter the project key when prompted. Check the proxy depth for your ingress. The service adds Render's external URL to its origin list. For a custom domain set `ORIGINS` to the exact HTTPS origins.
3. Deploy. [Render Blueprint settings](https://render.com/docs/blueprint-spec) configure a Docker service, database URL, pre-deploy migration and seed, and `/ready`. Future deploys are manual. Review logs for a successful checksum and healthy instance.
4. Run the checks below with the assigned HTTPS origin. Open a fresh browser session and place a simulated order. In Network verify incremental NDJSON from `/api/chat` and SSE frames from `/api/events` before delivery. Reconnect during delivery and check catch-up. Record verified URLs and results before submission.

```sh
export BASE_URL=https://YOUR-SERVICE.onrender.com
curl -fsS "$BASE_URL/ready"
npm run contract
npm run browser
```

For an existing production host with TLS termination and the required variables set, the equivalent process is

```sh
npm ci --include=dev
npm run build
npm run migrate && npm run seed
NODE_ENV=production HOST=0.0.0.0 npm start
```

The Docker image, hosted CI, proxy behavior, GitHub eligibility and deployment remain unverified. See [architecture](ARCHITECTURE.md), [walkthrough](WALKTHROUGH.md), [rubric](RUBRIC.md) and [resume checklist](PROGRESS.md).
