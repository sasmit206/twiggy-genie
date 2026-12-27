import { tighter } from './limits.js'
import { isDeepStrictEqual } from 'node:util'
import { fail, transaction, type DB, Problem } from './db.js'
import {
  inputs,
  outputs,
  type Args,
  type Profile,
  type Restaurant,
  type Dish,
  type Cart,
  type Tool,
  type Limits,
  type Order,
  type Result,
} from './schema.js'

export const needsSecond = (total: number) => total > 2000
export function travel(a: Profile, b: Restaurant) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lng - b.lng) * rad) / 2) ** 2
  return Math.ceil((2 * 6371 * Math.asin(Math.sqrt(Math.min(h, 1))) * 60) / 25)
}
function eligible(d: Dish, r: Restaurant, p: Profile, l: Limits, open = true) {
  if (r.city !== p.city) fail('LOCATION', 'Choose a restaurant in ' + p.city + '.')
  if (open && !r.is_open) fail('CLOSED', r.name + ' is closed.')
  if (
    (l.diet === 'jain' && (!d.jain_friendly || d.veg_type !== 'veg')) ||
    (l.diet === 'veg' && d.veg_type !== 'veg') ||
    (l.diet === 'eggetarian' && d.veg_type === 'nonveg')
  )
    fail('DIET', d.name + ' conflicts with your ' + l.diet + ' diet.')
  const unsafe = d.allergens.find((x) => l.exclude_allergens?.includes(x))
  if (unsafe) fail('ALLERGEN', d.name + ' contains ' + unsafe + '.')
  if (d.spice_level < (l.min_spice ?? 0) || d.spice_level > (l.max_spice ?? 5))
    fail('SPICE', 'Spice outside your range.')
  if (d.price > (l.max_price ?? Infinity)) fail('PRICE', 'Dish exceeds your price limit.')
  if (d.prep_minutes + travel(p, r) > (l.max_eta_minutes ?? Infinity))
    fail('ETA', 'Delivery misses your deadline.')
}
type Row = { d: Dish; r: Restaurant; quantity: number }
const facts =
  "select d.data d, r.data || jsonb_build_object('is_open',r.is_open) r from dishes d join restaurants r on d.restaurant_id=r.id "
const shop = (r: Restaurant) => ({
  restaurant_id: r.id,
  name: r.name,
  city: r.city,
  cuisine: r.cuisine,
  restaurant_rating: r.rating,
  is_open: r.is_open,
})
function fact({ id, ...d }: Dish, r: Restaurant, p: Profile) {
  return { ...d, dish_id: id, eta_minutes: d.prep_minutes + travel(p, r), available: r.is_open }
}
async function browse(db: DB, p: Profile, l: Limits, a: Args<'search_restaurants'>, id?: string) {
  if (a.city && a.city !== p.city) fail('LOCATION', 'Change your delivery city in Profile first.')
  const rows = (
    await db.query<Row>(facts + (id ? 'where r.id=$1' : 'where r.city=$1 and r.is_open'), [
      id ?? p.city,
    ])
  ).rows
  if (id && !rows.length) fail('UNKNOWN', 'Unknown restaurant.')
  if (id && rows[0].r.city !== p.city) fail('LOCATION', 'Restaurant outside delivery city.')
  const grouped = new Map<string, Result<'get_menu'>>()
  const match = (s: string, q = '') => s.toLowerCase().includes(q.toLowerCase())
  for (const { d, r } of rows) {
    if (
      !match(r.cuisine, a.cuisine) ||
      (!match(r.name, a.query) && !match(d.name, a.query) && !match(r.cuisine, a.query)) ||
      r.rating < (a.min_rating ?? 0) ||
      d.rating < (a.min_dish_rating ?? 0) ||
      d.price * (a.quantity ?? 1) > l.max_total!
    )
      continue
    try {
      eligible(d, r, p, l, !id)
    } catch (e) {
      if (e instanceof Problem) continue
      throw e
    }
    if (!grouped.has(r.id)) grouped.set(r.id, { ...shop(r), dishes: [] })
    grouped.get(r.id)!.dishes.push(fact(d, r, p))
  }
  const start = a.offset ?? 0
  const list = [...grouped.values()].sort(
    (x, y) =>
      y.restaurant_rating - x.restaurant_rating || x.restaurant_id.localeCompare(y.restaurant_id),
  )
  for (const menu of list)
    menu.dishes.sort((x, y) => y.rating - x.rating || x.dish_id.localeCompare(y.dish_id))
  if (id)
    return {
      ...shop(rows[0].r),
      dishes: (list[0]?.dishes ?? []).slice(start, start + (a.limit ?? 25)),
    }
  return {
    count: list.length,
    restaurants: list
      .slice(start, start + (a.limit ?? 5))
      .map((m) => ({ ...m, dishes: m.dishes.slice(0, 4) })),
  }
}
function summarize(
  rows: Row[],
  version: number,
  p: Profile,
  limits: Limits,
  strict: boolean,
): Cart {
  rows.sort((a, b) => a.d.id.localeCompare(b.d.id))
  const lines = rows.map(({ d, r, quantity }) => ({
    ...fact(d, r, p),
    quantity,
    subtotal: d.price * quantity,
  }))
  const total = lines.reduce((s, x) => s + x.subtotal, 0)
  let blocking_issue = null
  try {
    for (const { d, r, quantity } of rows) {
      if (r.id !== rows[0].r.id)
        fail('MIXED', 'Keep one restaurant per cart. Remove existing items first.')
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20)
        fail('QUANTITY', 'Choose 1 to 20 per dish.')
      eligible(d, r, p, limits)
    }
    if (total > limits.max_total!)
      fail(
        'BUDGET',
        '₹' + total + ' exceeds your ₹' + limits.max_total + ' limit. Would you like fewer items?',
      )
  } catch (e) {
    if (strict || !(e instanceof Problem)) throw e
    blocking_issue = e.message
  }
  return {
    version,
    lines,
    total,
    restaurant: rows.length ? shop(rows[0].r) : null,
    eta_minutes: Math.max(0, ...lines.map((x) => x.eta_minutes)),
    blocking_issue,
    limits,
  }
}
export async function invalidate(db: DB, owner: string) {
  await db.query('update quotes set active=false where owner=$1 and active', [owner])
}
export async function lockCart(db: DB, owner: string) {
  return (
    await db.query<{ version: number; limits: Limits }>(
      'select * from carts where owner=$1 for update',
      [owner],
    )
  ).rows[0]
}
async function edit(db: DB, rows: Row[], a: Args<'add_to_cart'>) {
  const op = a.operation ?? 'add'
  const index = rows.findIndex((x) => x.d.id === a.dish_id)
  if (index < 0 && op !== 'add') fail('MISSING', 'That line is not in your cart.')
  if (op === 'remove') {
    rows.splice(index, 1)
    return
  }
  let qty = a.quantity ?? 1
  if (op === 'swap') {
    if (!a.replacement_dish_id || a.replacement_dish_id === a.dish_id)
      fail('INVALID', 'Choose a different replacement dish.')
    qty = a.quantity ?? rows[index].quantity
    rows.splice(index, 1)
  }
  const id = op === 'swap' ? a.replacement_dish_id : a.dish_id
  const old = rows.find((x) => x.d.id === id)
  if (old) {
    old.quantity = op === 'set' ? qty : old.quantity + qty
    return
  }
  const row = (await db.query<Row>(facts + 'where d.id=$1 for share of r,d', [id])).rows[0]
  if (!row) fail('UNKNOWN', 'Unknown dish.')
  rows.push({ ...row, quantity: qty })
}
async function execute(db: DB, owner: string, tool: Tool, raw: unknown, clock: () => number) {
  if (tool === 'track_order' || tool === 'cancel_order')
    return statusFor(
      db,
      owner,
      inputs.track_order.parse(raw).order_id,
      clock,
      tool === 'cancel_order',
    )
  const c = await lockCart(db, owner)
  const { data: p, version: profile_version } = (
    await db.query<{ data: Profile; version: number }>('select * from profiles where owner=$1', [
      owner,
    ])
  ).rows[0]
  const effective = (limits: Limits) =>
    tighter({ diet: p.diet, max_total: p.budget, exclude_allergens: p.allergens }, limits)
  if (tool === 'search_restaurants' || tool === 'get_menu') {
    const a = inputs[tool].parse(raw)
    return browse(
      db,
      p,
      effective(tighter(c.limits, a)),
      a,
      tool === 'get_menu' ? inputs.get_menu.parse(raw).restaurant_id : undefined,
    )
  }
  const rows = (
    await db.query<Row>(
      "select d.data d,r.data || jsonb_build_object('is_open',r.is_open) r,l.quantity from lines l join dishes d on d.id=l.dish_id join restaurants r on r.id=d.restaurant_id where l.owner=$1 for share of d,r",
      [owner],
    )
  ).rows
  if (tool === 'add_to_cart') {
    const a = inputs.add_to_cart.parse(raw)
    if (a.version !== undefined && a.version !== c.version)
      fail('STALE', 'Refresh your cart before editing.')
    const previousShop = rows[0]?.r.id
    await edit(db, rows, a)
    if (previousShop && rows.some((x) => x.r.id !== previousShop))
      fail('MIXED', 'Choose a replacement from the same restaurant.')
    const limits = rows.length ? tighter(c.limits, a) : {}
    const cart = summarize(rows, c.version + 1, p, effective(limits), a.operation !== 'remove')
    await invalidate(db, owner)
    await db.query('update carts set version=version+1,limits=$2 where owner=$1', [owner, limits])
    await db.query('delete from lines where owner=$1', [owner])
    for (const row of rows)
      await db.query('insert into lines values ($1,$2,$3)', [owner, row.d.id, row.quantity])
    return cart
  }
  const cart = summarize(rows, c.version, p, effective(c.limits), tool !== 'view_cart')
  if (tool === 'view_cart') return cart
  if (!rows.length) fail('EMPTY', 'Your cart is empty.')
  const snapshot = { ...cart, profile_version, address: p.city + ' · ' + p.lat + ', ' + p.lng }
  const now = clock()
  async function issue(second: boolean) {
    await invalidate(db, owner)
    const expires = new Date(now + 300000)
    const { id } = (
      await db.query(
        'insert into quotes(owner,snapshot,expires,second) values ($1,$2,$3,$4) returning id',
        [owner, snapshot, expires, second],
      )
    ).rows[0]
    return {
      ...snapshot,
      confirmation_id: id,
      expires_at: expires.toISOString(),
      extra_confirmation_required: needsSecond(cart.total) && !second,
      second_confirmation: second,
    }
  }
  if (tool === 'preview_order') return issue(false)
  const { confirmation_id } = inputs.place_order.parse(raw)
  const q = (
    await db.query(
      'select * from quotes where id=$1 and owner=$2 and active and expires>$3 for update',
      [confirmation_id, owner, new Date(now)],
    )
  ).rows[0]
  if (!q || !isDeepStrictEqual(snapshot, q.snapshot))
    fail('STALE', 'Invalid or expired confirmation. Preview again.')
  if (needsSecond(cart.total) && !q.second) {
    const challenge = await issue(true)
    return {
      challenge,
      confirmation_id: challenge.confirmation_id,
      total: cart.total,
      second_confirmation_required: true,
    }
  }
  await invalidate(db, owner)
  const { id } = (
    await db.query(
      "insert into orders(owner,quote_id,total,eta,created,status) values ($1,$2,$3,$4,$5,'PLACED') returning id",
      [owner, q.id, cart.total, cart.eta_minutes, new Date(now)],
    )
  ).rows[0]
  for (const line of cart.lines)
    await db.query('insert into order_lines values ($1,$2,$3)', [id, line.dish_id, line])
  await db.query("insert into events values ($1,'PLACED',$2)", [id, new Date(now)])
  await db.query('delete from lines where owner=$1', [owner])
  await db.query("update carts set version=version+1,limits='{}' where owner=$1", [owner])
  const order = await statusFor(db, owner, id, () => now, false)
  return {
    order,
    order_id: id,
    total: order.total,
    status: order.status,
    second_confirmation_required: false,
  }
}
const stages = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const
async function statusFor(
  db: DB,
  owner: string,
  id: string,
  clock: () => number,
  cancel: boolean,
): Promise<Order> {
  const o = (
    await db.query('select * from orders where id=$1 and owner=$2 for update', [id, owner])
  ).rows[0]
  if (!o) fail('UNKNOWN', 'Order not found.', 404)
  const step = Number(process.env.STEP_MS) || 60000,
    now = clock()
  async function transition(status: string, at: number) {
    await db.query('insert into events values($1,$2,$3) on conflict do nothing', [
      id,
      status,
      new Date(at),
    ])
    await db.query('update orders set status=$2 where id=$1', [id, status])
    o.status = status
  }
  if (o.status !== 'CANCELLED') {
    for (
      let i = stages.indexOf(o.status) + 1;
      i < stages.length && +o.created + i * step <= now;
      i++
    )
      await transition(stages[i], +o.created + i * step)
    if (cancel) {
      if (!['PLACED', 'ACCEPTED'].includes(o.status))
        fail('LATE', 'Already ' + o.status + '. Cancellation is closed.')
      await transition('CANCELLED', now)
    }
  }
  const timeline = (
    await db.query("select * from events where order_id=$1 order by at, (status='CANCELLED')", [id])
  ).rows.map((e) => ({ status: e.status, at: e.at.toISOString() }))
  const lines = (
    await db.query('select snapshot from order_lines where order_id=$1 order by dish_id', [id])
  ).rows.map((l) => l.snapshot)
  return { order_id: id, lines, status: o.status, total: o.total, eta_minutes: o.eta, timeline }
}
export async function call<T extends Tool>(
  owner: string,
  tool: T,
  args: unknown,
  clock = Date.now,
): Promise<Result<T>> {
  inputs[tool].parse(args)
  return transaction(
    async (db) => outputs[tool].parse(await execute(db, owner, tool, args, clock)) as Result<T>,
  )
}
