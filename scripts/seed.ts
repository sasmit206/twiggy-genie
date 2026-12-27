import { dataset, checksum } from './data'
import { pool, transaction } from '../src/db'
const { shops, dishes } = await dataset()
await transaction(async (db) => {
  await db.query(
    "insert into restaurants select x->>'id',x->>'city',(x->>'is_open')::boolean,x from jsonb_array_elements($1) x on conflict(id) do update set data=excluded.data,is_open=excluded.is_open,city=excluded.city",
    [JSON.stringify(shops)],
  )
  await db.query(
    "insert into dishes select x->>'id',x->>'restaurant_id',x from jsonb_array_elements($1) x on conflict(id) do update set data=excluded.data,restaurant_id=excluded.restaurant_id",
    [JSON.stringify(dishes)],
  )
})
console.log('Validated v1, seeded', shops.length, dishes.length, checksum)
await pool.end()
