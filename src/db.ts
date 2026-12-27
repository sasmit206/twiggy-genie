import 'dotenv/config'
import pg from 'pg'
export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.DATABASE_URL ||
    'postgres://postgres:twiggy@127.0.0.1:55432/postgres',
  max: process.env.VERCEL ? 10 : 24,
  idleTimeoutMillis: 8000,
})
export type DB = pg.PoolClient
export async function transaction<T>(fn: (db: DB) => Promise<T>) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const result = await fn(db)
    await db.query('COMMIT')
    return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}
export class Problem extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export function fail(code: string, message: string, status = 400): never {
  throw new Problem(code, message, status)
}
