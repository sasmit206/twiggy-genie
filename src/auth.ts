import { createHash, randomBytes } from 'node:crypto'
import { parseCookie } from 'cookie'
import { type Request, type Response } from 'express'
import { pool, transaction, fail, type DB } from './db.js'
import type { Profile } from './schema.js'
export const secret = () => randomBytes(32).toString('base64url')
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export async function createUser(p: Profile, email?: string, hash?: string) {
  return transaction(async (db) => {
    const u = (
      await db.query(
        'insert into users(email,password_hash) values($1,$2) on conflict do nothing returning id',
        [email, hash],
      )
    ).rows[0]
    if (!u) fail('EXISTS', 'Email already registered.', 409)
    await db.query('insert into profiles(owner,data) values($1,$2)', [u.id, p])
    await db.query('insert into carts(owner) values($1)', [u.id])
    await db.query('insert into conversations(owner) values($1)', [u.id])
    return u.id as string
  })
}
type Kind = 'web' | 'agent' | 'eval'
export async function issue(owner: string, kind: Kind, db: DB | typeof pool = pool) {
  const token = secret(),
    csrf = secret()
  const seconds = { agent: 180, web: 86400, eval: 7200 }[kind]
  await db.query('insert into credentials values ($1,$2,$3,$4,$5)', [
    digest(token),
    owner,
    kind,
    csrf,
    new Date(Date.now() + seconds * 1000),
  ])
  return { token, csrf }
}
export async function login(res: Response, owner: string) {
  const { token, csrf } = await issue(owner, 'web')
  res
    .cookie('twiggy', token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 86400000,
    })
    .json({ csrf })
}
export async function auth(req: Request, bearerOnly = false) {
  const bearer = req.headers.authorization?.match(/^Bearer ([\w-]+)$/i)?.[1]
  const token = bearer || (!bearerOnly && parseCookie(req.headers.cookie || '').twiggy)
  if (!token) fail('AUTH', 'Authentication required.', 401)
  const c = (
    await pool.query<{ owner: string; kind: Kind; csrf: string; digest: string }>(
      'select owner,kind,csrf,digest from credentials where digest=$1 and expires>now()',
      [digest(token)],
    )
  ).rows[0]
  if (!c || Boolean(bearer) === (c.kind === 'web')) fail('AUTH', 'Session expired or invalid.', 401)
  if (!bearer && req.method !== 'GET' && req.headers['x-csrf-token'] !== c.csrf)
    fail('CSRF', 'Reload to refresh your session.', 403)
  return c
}
export async function saved(owner: string): Promise<Profile> {
  return (await pool.query('select data from profiles where owner=$1', [owner])).rows[0].data
}
