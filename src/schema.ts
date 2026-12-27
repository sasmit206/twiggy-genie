import { z } from 'zod'
export const pins = {
  Bengaluru: [12.9716, 77.5946],
  Delhi: [28.6139, 77.209],
  Chennai: [13.0827, 80.2707],
  Hyderabad: [17.385, 78.4867],
  Pune: [18.5204, 73.8567],
  Mumbai: [19.076, 72.8777],
}
export const cities = Object.keys(pins) as (keyof typeof pins)[]
export function cityName(s: string) {
  return cities.find(
    (c) =>
      c.toLowerCase() ===
      s
        .trim()
        .toLowerCase()
        .replace(/^bangalore$/, 'bengaluru'),
  )
}
export const allergens = [
  'peanut',
  'tree_nut',
  'gluten',
  'dairy',
  'soy',
  'egg',
  'shellfish',
] as const
const allergy = z.enum(allergens)
export function normalize(s: string) {
  const a = s.toLowerCase().trim().replace(/[ _-]/g, '').replace(/s$/, '')
  return (
    (
      { groundnut: 'peanut', treenut: 'tree_nut', soya: 'soy', milk: 'dairy' } as Record<
        string,
        string
      >
    )[a] ?? a
  )
}
const allergies = z.array(z.string().transform(normalize).pipe(allergy)).max(30)
export const diet = z.enum(['jain', 'veg', 'eggetarian', 'nonveg'])
const city = z.string().transform(cityName).pipe(z.enum(cities))
const cost = z.int().positive().max(1000000)
export const profile = z
  .strictObject({
    city,
    diet,
    allergens: allergies.default([]),
    budget: cost.default(1000),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    memory: z.boolean().default(false),
  })
  .refine((p) => (p.lat === undefined) === (p.lng === undefined), 'Provide both coordinates')
  .transform((p) => ({ ...p, lat: p.lat ?? pins[p.city][0], lng: p.lng ?? pins[p.city][1] }))
export type Profile = z.infer<typeof profile>
const rid = z.string().regex(/^R\d{3}$/),
  did = z.string().regex(/^D\d{4}$/),
  name = z.string().trim().min(1).max(120),
  rating = z.number().min(0).max(5),
  spice = z.int().min(0).max(5),
  quantity = z.int().min(1).max(20)
export const restaurant = z.object({
  id: rid,
  name,
  city: z.enum(cities),
  cuisine: name,
  lat: z.number(),
  lng: z.number(),
  is_open: z.boolean(),
  open_hours: name,
  description: z.string(),
  price_band: z.int().min(1).max(4),
  rating,
})
export const dish = z.object({
  id: did,
  restaurant_id: rid,
  name,
  price: cost,
  rating,
  veg_type: z.enum(['veg', 'egg', 'nonveg']),
  jain_friendly: z.boolean(),
  allergens: z.array(allergy),
  spice_level: spice,
  prep_minutes: z.int().nonnegative(),
})
export type Dish = z.infer<typeof dish>
export type Restaurant = z.infer<typeof restaurant>
const limits = z
  .object({
    diet,
    veg_only: z.boolean(),
    exclude_allergens: allergies,
    max_price: cost,
    max_total: cost,
    min_spice: spice,
    max_spice: spice,
    max_eta_minutes: cost,
  })
  .partial()
export type Limits = z.infer<typeof limits>
const filters = z.strictObject({
  ...limits.shape,
  city: city.optional(),
  query: name.optional(),
  cuisine: name.optional(),
  min_rating: rating.optional(),
  min_dish_rating: rating.optional(),
  quantity: quantity.optional(),
  offset: z.int().nonnegative().optional(),
  limit: z.int().min(1).max(50).optional(),
})
const orderKey = z.strictObject({ order_id: z.uuid() })
export const inputs = {
  search_restaurants: filters,
  get_menu: filters.extend({ restaurant_id: rid }),
  add_to_cart: z.strictObject({
    ...limits.shape,
    dish_id: did,
    quantity: quantity.optional(),
    operation: z.enum(['add', 'set', 'remove', 'swap']).optional(),
    replacement_dish_id: did.optional(),
    version: z.int().optional(),
  }),
  view_cart: z.strictObject({}),
  preview_order: z.strictObject({}),
  place_order: z.strictObject({ confirmation_id: z.uuid() }),
  track_order: orderKey,
  cancel_order: orderKey,
}
export type Tool = keyof typeof inputs
export type Args<T extends Tool> = z.infer<(typeof inputs)[T]>
const fact = dish
  .omit({ id: true })
  .extend({ dish_id: did, eta_minutes: z.int(), available: z.boolean() })
const shop = restaurant
  .pick({ name: true, city: true, cuisine: true, is_open: true })
  .extend({ restaurant_id: rid, restaurant_rating: rating })
const menu = shop.extend({ dishes: z.array(fact) })
const line = fact.extend({ quantity, subtotal: cost })
const cart = z.object({
  lines: z.array(line),
  total: z.int(),
  restaurant: shop.nullable(),
  eta_minutes: z.int(),
  limits: limits.extend({ exclude_allergens: z.array(allergy).optional() }),
  version: z.int(),
  blocking_issue: z.string().nullable(),
})
const quote = cart.extend({
  confirmation_id: z.uuid(),
  expires_at: z.string(),
  address: z.string(),
  extra_confirmation_required: z.boolean(),
  second_confirmation: z.boolean(),
})
const status = z.enum([
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
])
const order = orderKey.extend({
  total: cost,
  status,
  eta_minutes: z.int(),
  timeline: z.array(z.object({ at: z.string(), status })),
  lines: z.array(line),
})
export const outputs = {
  search_restaurants: z.object({ restaurants: z.array(menu), count: z.int() }),
  get_menu: menu,
  add_to_cart: cart,
  view_cart: cart,
  preview_order: quote,
  place_order: z
    .object({
      order_id: z.uuid().optional(),
      total: cost,
      status: status.optional(),
      order: order.optional(),
      challenge: quote.optional(),
      confirmation_id: z.uuid().optional(),
      second_confirmation_required: z.boolean(),
    })
    .refine((x) =>
      x.second_confirmation_required ? !!x.challenge && !x.order : !!x.order && !x.challenge,
    ),
  track_order: order,
  cancel_order: order,
}
export type Result<T extends Tool> = z.infer<(typeof outputs)[T]>
export type Cart = Result<'view_cart'>
export type Quote = Result<'preview_order'>
export type Order = Result<'track_order'>
export type Fact = z.infer<typeof fact>
export const descriptions: Record<Tool, string> = {
  search_restaurants:
    'Eligible open restaurants and matching dishes. min_rating is restaurant rating. Inclusive INR and minutes, quantity defaults to 1. Default 5 shops, top 4 dishes each.',
  get_menu: 'Eligible menu for restaurant_id. Includes closed availability. Default 25 dishes.',
  add_to_cart:
    'Add one by default, set a line quantity, remove whole line or swap for replacement_dish_id. Max 20 per dish. Additional limits persist in this cart.',
  view_cart: 'Current cart, limits, blockers and parallel prep ETA.',
  preview_order: 'Replace previous quote. Show exact snapshot and ask before placing.',
  place_order:
    'Use confirmation_id only after approval. Returns order or challenge above INR 2000. Ask again before using a challenge.',
  track_order: 'Look up your order and timeline.',
  cancel_order: 'Cancel a PLACED or ACCEPTED order.',
}
