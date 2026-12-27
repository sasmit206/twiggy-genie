import { fresh } from './helpers'
const c = await fresh({ diet: 'veg', city: 'Bengaluru', allergens: ['peanut'], budget: 500 })
console.log('Discovered', c.tools.length)
const s = await c.run('search_restaurants', {})
const r = s.restaurants[0]
const menu = await c.run('get_menu', { restaurant_id: r.restaurant_id })
const d = menu.dishes[0]
console.log(r.restaurant_id, d.dish_id, d.name)
await c.run('add_to_cart', { dish_id: d.dish_id })
console.log('Total', (await c.run('view_cart')).total)
const q = await c.run('preview_order')
const placed = await c.run('place_order', { confirmation_id: q.confirmation_id })
console.log('Track', (await c.run('track_order', { order_id: placed.order!.order_id })).status)
await c.close()
