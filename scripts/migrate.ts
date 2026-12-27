import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { pool } from '../src/db'
await migrate(drizzle(pool), { migrationsFolder: 'migrations' })
await pool.end()
