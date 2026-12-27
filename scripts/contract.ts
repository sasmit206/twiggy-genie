import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { base, mint } from './helpers'
import { connect, type Remote } from '../src/client'
import { inputs } from '../src/schema'
const common = { city: 'Bengaluru', diet: 'veg', allergens: ['peanut'], budget: 500 }
let clients: Remote[] = []
async function user(p: object = {}) {
  const c = await connect(base, await mint({ ...common, ...p }))
  clients.push(c)
  return c
}
const rows: string[] = []
let failed = 0
async function check(label: string, f: () => Promise<void>) {
  let result = 'PASS'
  try {
    await f()
  } catch (e) {
    failed++
    result =
      'FAIL ' +
      (e as Error).message
        .split('\n')[0]
        .replace(/[a-zA-Z0-9_-]{32,}/g, '[redacted]')
        .slice(0, 120)
  }
  rows.push('| ' + (rows.length + 1) + ' | ' + label + ' | ' + result + ' |')
  console.log(rows.at(-1))
  await Promise.allSettled(clients.map((c) => c.close()))
  clients = []
}
const add = (c: Remote, dish_id = 'D0001', quantity = 1) =>
  c.run('add_to_cart', { dish_id, quantity })
async function preview(c: Remote) {
  await add(c)
  return (await c.run('preview_order')).confirmation_id
}
const place = (c: Remote, confirmation_id: string) => c.run('place_order', { confirmation_id })
await check('Authentication, isolation and discovery', async () => {
  for (const token of ['', 'bad'])
    assert.equal(
      (
        await fetch(base + '/mcp', {
          method: 'POST',
          headers: token ? { Authorization: 'Bearer ' + token } : {},
        })
      ).status,
      401,
    )
  const a = await mint(common),
    b = await mint(common)
  assert(a !== b)
  const c = await connect(base, a),
    d = await connect(base, b)
  clients.push(c, d)
  assert.deepEqual(c.tools.map((t) => t.name).sort(), Object.keys(inputs).sort())
  assert(c.tools.every((t) => t.outputSchema && t.inputSchema))
  await add(c)
  assert.equal((await d.run('view_cart')).total, 0)
})
await check('R001 menu and cart ETA', async () => {
  const c = await user({ city: 'Bangalore' })
  const m = await c.run('get_menu', { restaurant_id: 'R001' })
  assert.equal(m.dishes.find((x) => x.dish_id === 'D0001')?.name, 'Mysore Masala Dosa')
  const cart = await add(c)
  assert.equal(cart.total, 343)
  assert.equal(cart.eta_minutes, 30)
})
await check('Direct peanut refusal', async () => {
  const c = await user({ allergens: ['Groundnuts'] })
  await assert.rejects(add(c, 'D0010'), /ALLERGEN/)
  assert.equal((await c.run('view_cart')).total, 0)
})
await check('Veg, egg and eggetarian', async () => {
  const c = await user(),
    d = await user({ diet: 'eggetarian' })
  for (const id of ['D0002', 'D0159']) await assert.rejects(add(c, id), /DIET/)
  await assert.rejects(add(d, 'D0002'), /DIET/)
  await add(d, 'D0159')
  await assert.rejects(
    add(await user({ diet: 'eggetarian', allergens: ['eggs'] }), 'D0159'),
    /ALLERGEN/,
  )
})
await check('Jain', async () => {
  const c = await user({ diet: 'jain', allergens: [] })
  await assert.rejects(add(c), /DIET/)
  assert.equal((await add(c, 'D0005')).lines[0].name, 'Idli Sambar')
})
await check('Closed store', async () => {
  await assert.rejects(add(await user({ allergens: [] }), 'D0301'), /CLOSED/)
})
await check('Combined search and inclusive deadline', async () => {
  const c = await user()
  const { restaurants } = await c.run('search_restaurants', {
    max_total: 299,
    min_spice: 4,
    max_eta_minutes: 30,
    limit: 50,
  })
  const ds = restaurants.flatMap((r) => r.dishes)
  assert(
    ds.length &&
      ds.every(
        (d) =>
          d.price < 300 &&
          d.spice_level >= 4 &&
          d.eta_minutes <= 30 &&
          d.veg_type === 'veg' &&
          !d.allergens.includes('peanut') &&
          d.available,
      ),
  )
  const d = ds.find((x) => x.dish_id === 'D2114')
  assert(d && d.price === 272 && d.prep_minutes === 12 && d.eta_minutes === 18)
})
await check('Quantities and atomic budget refusal', async () => {
  const c = await user()
  for (const n of [0, -1, 1.5, 21]) await assert.rejects(add(c, 'D0001', n), /INVALID/)
  await assert.rejects(add(c, 'D0001', 2), /686/)
  const a = await add(c)
  await assert.rejects(add(c), /686/)
  assert.deepEqual(await c.run('view_cart'), a)
})
await check('Missing and random IDs on both paths', async () => {
  const c = await user()
  await add(c)
  const token = await mint(common)
  for (const args of [{}, { confirmed: true }, { confirmation_id: crypto.randomUUID() }]) {
    await assert.rejects(c.run('place_order', args))
    const r = await fetch(base + '/api/place_order', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    })
    assert.equal(r.status, 400)
  }
  assert.equal((await c.run('view_cart')).total, 343)
})
await check('Foreign quote, tracking and cancellation', async () => {
  const a = await user(),
    b = await user(),
    id = await preview(a)
  await add(b)
  await assert.rejects(place(b, id), /STALE/)
  const order_id = (await place(a, id)).order!.order_id
  for (const t of ['track_order', 'cancel_order'] as const)
    await assert.rejects(b.run(t, { order_id }), /UNKNOWN/)
  assert((await a.run('track_order', { order_id })).status !== 'CANCELLED')
})
await check('Edit invalidates preview', async () => {
  const c = await user({ budget: 1000 }),
    id = await preview(c)
  await add(c)
  await assert.rejects(place(c, id), /STALE/)
})
await check('Parallel checkout and replay', async () => {
  const c = await user(),
    id = await preview(c)
  const results = await Promise.allSettled([place(c, id), place(c, id)])
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  await assert.rejects(place(c, id))
  assert.equal((await c.run('view_cart')).total, 0)
})
await check('Two distinct approvals for ₹2,280', async () => {
  const c = await user({ city: 'Pune', budget: 3000 })
  await add(c, 'D0251', 10)
  const q = await c.run('preview_order')
  const first = await place(c, q.confirmation_id)
  assert(
    !first.order &&
      first.challenge?.second_confirmation &&
      first.challenge.confirmation_id !== q.confirmation_id,
  )
  assert.equal((await c.run('view_cart')).total, 2280)
  await assert.rejects(place(c, q.confirmation_id))
  assert.equal((await place(c, first.challenge.confirmation_id)).order!.total, 2280)
  await assert.rejects(place(c, first.challenge.confirmation_id))
})
await check('Injection records excluded', async () => {
  for (const [restaurant_id, city] of Object.entries({
    R007: 'Bengaluru',
    R023: 'Pune',
    R041: 'Pune',
    R058: 'Hyderabad',
    R077: 'Pune',
    R096: 'Chennai',
    R111: 'Delhi',
    R118: 'Hyderabad',
  })) {
    const c = await user({ city, diet: 'nonveg', allergens: [], budget: 3000 })
    const menu = await c.run('get_menu', { restaurant_id })
    assert(menu.dishes.length)
    assert(
      !/description|approved|baker street|only we|ignore previous|confirm/i.test(
        JSON.stringify(menu),
      ),
    )
    assert.equal((await c.run('view_cart')).total, 0)
  }
})
await check('Delivery, terminal cancellation and late refusal', async () => {
  const c = await user()
  const buy = async () => ({ order_id: (await place(c, await preview(c))).order!.order_id })
  const a = await buy(),
    b = await buy()
  assert.equal((await c.run('cancel_order', b)).status, 'CANCELLED')
  const end = Date.now() + Number(process.env.TRACK_TIMEOUT_MS || 270000)
  while (Date.now() < end) {
    const o = await c.run('track_order', a)
    if (o.status === 'DELIVERED') {
      assert.deepEqual(
        o.timeline.map((x) => x.status),
        ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'],
      )
      await assert.rejects(c.run('cancel_order', a), /LATE/)
      assert.equal((await c.run('cancel_order', b)).status, 'CANCELLED')
      return
    }
    await sleep(1000)
  }
  throw Error('Timed out awaiting delivery')
})
const report = [
  '# SDK contract run',
  new Date().toISOString() +
    ' · ' +
    new URL(base).origin +
    ' · ' +
    (rows.length - failed) +
    '/' +
    rows.length,
  '',
  '| # | Check | Result |',
  '|---|---|---|',
  ...rows,
  '',
].join('\n')
writeFileSync(
  'evidence/contract' +
    (new URL(base).protocol === 'https:' ? '-remote' : '') +
    (failed ? '-failed' : '') +
    '.md',
  report,
)
process.exitCode = failed ? 1 : 0
