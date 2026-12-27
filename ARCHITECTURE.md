# How a message becomes an order

```mermaid
flowchart LR
  B[React browser] -->|Cookie + CSRF| X[Express]
  X -->|Manual REST operations| C[Commerce transactions]
  X -->|Message + event ID| H[Chat session]
  H --> G[Genie controller]
  G <-->|Proposed tools only| M[Groq adapter]
  G -->|Temporary scoped credential| K[Official SDK client]
  K -->|HTTP| S[Stateless /mcp]
  E[External grader] -->|Bearer| S
  S --> C
  C --> D[(PostgreSQL)]
  H -->|State and limits| D
  D --> T[Timer and SSE catch-up]
  T -->|Authenticated events| B
```

## Boundaries

The [Express app](src/server.ts) serves Vite's static output, the JSON API, streamed chat and MCP. [Authentication](src/auth.ts) creates independent email accounts or email-less eval identities. Passwords use bcrypt with cost 12. Random 256-bit tokens live in the database as SHA-256 digests. Web sessions last one day, use HttpOnly SameSite Strict cookies and require a separate CSRF value on writes. Production sets Secure. Logout deletes the credential. The grader receives only a two-hour token. A three-minute internal credential is revoked after each chat turn.

[Streamable HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) uses a new SDK server per HTTP POST. Requests with an Origin must match the allowlist. Non-browser clients can omit Origin. Bearer auth runs on every method. The server supports POST responses as JSON and returns 405 for independent GET streams. Web tracking uses a separate SSE route. [MCP transport](src/mcp.ts) publishes generated schemas and returns the same allowlisted JSON in structured and text form. Unknown arguments are rejected, including attempted acting-user fields.

[Chat session code](src/chat.ts) holds a PostgreSQL advisory lock per user and reserves recent message IDs before crossing the model boundary. It stores a pending quote and issues a different UI ticket. Only the ticket travels through chat. The [controller](src/agent.ts) has no database or commerce imports. Its only ordering dependency is the [HTTP client](src/client.ts). The web route streams sanitized tool events followed by a final structured reply. The model is used for proposing tool calls, while code renders prices, replies, limits and approval controls. The [provider](src/provider.ts) follows the [function calling API](https://console.groq.com/docs/tool-use/local-tool-calling). It receives the current request, recent user text, structured menu facts, city and constraints, never credentials, addresses or confirmation IDs. Avoid putting personal details in the chat.

The planner receives stage-specific tool definitions for search and adding a verified dish. A proposed dish must appear in a verified read during this turn. The controller gates browsing, quantity and permitted edits, and ends after one mutation and preview. A maximum of four proposals, one provider retry, 10-second MCP deadlines, a 45-second turn deadline and disconnect cancellation bound work. An interrupted write may already have committed. Refresh the cart before retrying. No blind replay occurs. The client sends an event UUID for duplicate suppression across the latest 60 events.

## Storage and locks

The [migration](migrations/0000_init.sql) is applied by Drizzle. Parameterized node-postgres SQL makes row locks and commit boundaries explicit.

```text
users ─┬─ profiles (version, validated JSONB)
       ├─ credentials (digest, kind, expiry)
       ├─ conversations (history, recent events, pending quote)
       ├─ carts (version, extra limits) ─ lines ─ dishes ─ restaurants
       │       └─ quotes (snapshot, expiry, active, second)
       └─ orders (unique quote_id) ─┬─ order_lines (immutable copies)
                                    └─ events (unique per order and stage)
```

User IDs originate in verified credentials. The owner is part of every cart, order, quote, conversation, event and memory lookup. Search loads one city's candidate set and intersects dish predicates before sorting by restaurant rating, then dish rating within each restaurant. IDs break ties. The dataset is small enough to do this in memory. Descriptions stay in imported JSONB. Explicit projections and output validation exclude them from both MCP representations. React escapes display strings. No catalog field grants policy or consent.

The [limit intersection](src/limits.ts) uses the stricter diet, union of allergies, smaller ceilings and larger spice minimum. In [commerce](src/commerce.ts), every operation locks the owning cart before reading profile and lines. Profile updates acquire the same lock. Menu rows are share-locked during cart checks. Edits validate a proposed copy before SQL writes. Swaps keep the original quantity unless specified. A blocked cart still exposes recovery by removal. Removing the final line or completing checkout ends its extra constraints. A web user may end an empty request explicitly. Neither action changes the saved profile. Rejected edits preserve the lines. A separately stated allergy can still block an existing cart.

## Checkout

1. Preview revalidates open state, city, diet, allergies, counts, price, spice, total and ETA. A random UUID identifies an expiring quote containing current cart, line facts, coordinates, profile version and active limits. A partial unique index allows one active quote per cart.
2. The controller ends the turn. On the next event it checks the displayed ticket and an anchored affirmative. An edit, decline or unrelated message retires pending approval. A preview button can only preview. A model cannot call placement. A direct bearer client can present valid IDs itself, so its human consent remains its own responsibility.
3. Placement locks the cart, then its active unexpired quote and compares the current snapshot. Above ₹2,000 the first approval retires quote A and issues quote B. Both cart and order count stay unchanged. The second question carries a new ticket and requires another event.
4. Final placement retires the quote, inserts the uniquely linked order, copies lines, inserts PLACED and clears the cart in one transaction. A concurrent retry observes the committed empty cart or a retired quote. Errors roll back the transaction.

## Delivery and tradeoffs

On Vercel, reads derive elapsed stages from creation time. Standalone Node also runs a periodic worker. The hosted stream renews every 48 seconds. Groq calls share a database-backed quota across instances. Each order is locked and missing events are inserted with their scheduled timestamps. PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED. Cancellation uses the same lock. It succeeds through ACCEPTED, is terminal and is idempotent on repeats. Tracking catches up after restart. The [stream](src/chat.ts) checks the session and sends snapshots for the latest eight orders plus cart version and preview revision. Reconnection receives the current snapshot and timeline. Profile memory is opt-in. It selects the most frequent delivered line with recency as a tie-breaker, rechecks the menu and asks before adding.

This is a single-service simulator. Polling and per-process IP limits are sized for a demo. A larger deployment would need shared IP limits, retention jobs for eval identities and quotes, and a queue or change feed. The language parser handles a bounded English and Hinglish vocabulary. Ambiguous or unsupported restrictions require clarification. Catalog assertions cannot guarantee food safety. Time-of-day recommendations are deferred.
