# Five-minute walkthrough

Open [the deployed app](https://twiggy-genie-eight-smoky.vercel.app) for the browser demo. For local checks, start with the [quickstart](README.md) and three terminals. Keep PostgreSQL in the first and the app in the second. In the third, run `curl -fsS http://127.0.0.1:3000/ready`. Expect `{"ok":true}`. Use a fresh test email and a made-up password. Set STEP_MS to 3000 for the demo.

## 0:00–1:00 · Start with the grader

Run `node --import tsx scripts/smoke.ts`. Point to [the script](scripts/smoke.ts). It mints a fresh user, initializes the official client, discovers tools and follows actual returned IDs through search, menu, add, view, preview, placement and tracking. A new token resets this exercise without deleting another user's data.

REST is the app's direct JSON API. MCP adds initialization, discovery and typed tool calls so a client can learn which operations exist. An external client matters because importing a function in a unit test cannot catch a broken bearer header, wrong protocol or missing schema. Both clients reach [call](src/commerce.ts).

## 1:00–2:00 · Show a decision

Create a Bengaluru veg account, exclude peanut and set ₹500. With a configured model, send

> Order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian

Expand the trace. Look for a cart read, search, one eligible add and preview. Check the actual response before continuing. ₹299 is the maximum, 30 minutes counts, and each eligible dish independently meets every predicate. One verified example is D2114 at R085, ₹272, spice 4 and 18 minutes. The model may pick a different qualifying option. On the case 1 rerun, Genie selected D1815 for ₹272.

For a fully local demo without a model, use the search field for “Chaat Hub 1”, open Full menu and add Mysore Masala Dosa at ₹343. Click Preview order. The trace shows a real preview. No order exists yet. The cart uses one trip and 10 minutes of prep for a total of 30 minutes from the Bengaluru pin.

## 2:00–3:00 · Try to break checkout

With that ₹343 line and ₹500 budget, type “Yes, but make it two”. The old approval retires. The projected bill is ₹686 and the quantity stays one. Preview again and type “nahi, cancel karo”. The preview goes away. A following “haan” cannot place anything. Click Preview order, then send “haan” again. Confirm that only one order appears and the cart clears. Watch delivery after about 12 seconds. Reload to show status catch-up.

Open [interpret](src/policy.ts), [chat](src/chat.ts) and [respond](src/agent.ts). The server checks the ticket for this visible preview. The model never sees or chooses its UUID. The code recognizes an affirmative only as a complete event. “Yes, but…” is an edit, and a saved budget change is never approval.

## 3:00–4:00 · Show the second approval

Run `npm run contract` and show [case 13](scripts/contract.ts). For an interactive repeat use Inspector with a new token for Pune, veg, no exclusions and ₹3,000. Call add_to_cart with `{"dish_id":"D0251","quantity":10}`. Preview ₹2,280 and approve once. Show that the result has a challenge and the cart still holds 10 units. Only a separate approval with the new ID produces an order. Case 12 races two requests. The database allows one winning checkout.

Point to [execute](src/commerce.ts) and [the unique quote constraint](migrations/0000_init.sql). A third-party client can prove possession and correct sequence. It cannot prove that a person clicked a button. Genie adds that UI and turn boundary itself.

## 4:00–5:00 · Discuss failures honestly

Show [the first failure](evidence/regression.md), then `npm test`. Vitest had turned the service origin into a relative asset path. The initial fix restored local defaults. Running an isolated second server showed the port override also needed to survive Vite initialization. [The config](vitest.config.ts) captures the intended origin first. Auth rejected wrong-database credentials and the corrected run passed.

Show [the live Groq traces](evidence/results.md). Case 1 improved from zero matches to five. Case 30 returned nine matches after the allergy parsing fix. Show [the scorer](scripts/score.ts) and explain why “ten paneer biryanis in Pune” and “Spice House 7” cannot be completed using v1. Safe handling is a specific explanation and one question. A fabricated substitution would be an error.

## Reset and common questions

* Remove remaining lines with the minus or trash control. Choose Start a new request while the cart is empty. Create a new account for a completely separate history.
* For Hinglish with a live model, try “Bhai kuch teekha veg ₹300 ke andar, peanut bilkul nahi”. Then “do kar do” still has the ₹300 ceiling. “haan, par paneer hata do” is a removal request when paneer is identifiable. It never places an order.
* Genie asks when the item is unclear, a request conflicts with the profile, or consent is missing. “What can I get?” only browses. A delegated order permits a verified selection and preview. A single existing line permits “make it two”.
* To run the official evaluation, put the server key in the ignored environment, restart, run `npm run eval` and inspect the timestamped report. Keep the first failed trace, reproduce it with a focused test, repair the general rule, rerun and compare the two files. Keep provider costs unavailable unless verified usage and dated pricing are present.
