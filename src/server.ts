import { publicQuota } from './quota.js'
import { configured, watchLocalKey, setScheduler } from './provider.js'
import { chatRoutes, tick } from './chat.js'
import express, { type ErrorRequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { pool, transaction, fail } from './db.js'
import { profile, inputs, type Tool } from './schema.js'
import { call, invalidate, lockCart } from './commerce.js'
import { mcp, explain } from './mcp.js'
import { auth, createUser, issue, login, saved } from './auth.js'
const hosted = Boolean(process.env.VERCEL)
if (hosted) setScheduler(publicQuota)
else watchLocalKey()
const app = express(),
  port = Number(process.env.PORT) || 3000
const origins = (
  process.env.ORIGINS || 'http://localhost:' + port + ',http://127.0.0.1:' + port
).split(',')
if (hosted) {
  for (const domain of [process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL])
    if (domain) origins.push('https://' + domain)
  app.set('trust proxy', 1)
}
if (process.env.RENDER_EXTERNAL_URL) origins.push(process.env.RENDER_EXTERNAL_URL)
if (process.env.PROXY_HOPS) app.set('trust proxy', Number(process.env.PROXY_HOPS))
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy':
      "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    'Cache-Control': 'no-store',
  })
  if (req.headers.origin && !origins.includes(req.headers.origin)) return res.sendStatus(403)
  next()
})
app.use(express.json({ limit: '32kb' }))
const limit = (n: number) =>
  rateLimit({
    windowMs: 60000,
    limit: n,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many requests. Pause for a minute.' },
  })
app.get('/health', (_req, res) => res.json({ ok: true }))
app.get('/ready', async (_req, res) => {
  const { ok } = (
    await pool.query(
      'select (select count(*) from dishes)=3000 and (select count(*) from restaurants)=120 ok',
    )
  ).rows[0]
  res.status(ok ? 200 : 503).json({ ok })
})
app.post('/api/eval/token', limit(180), async (req, res) => {
  const owner = await createUser(profile.parse(req.body))
  res.json({ token: (await issue(owner, 'eval')).token })
})
const account = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z
    .string()
    .min(8)
    .refine((s) => Buffer.byteLength(s) <= 72),
})
app.post(['/api/signup', '/api/login'], limit(20), async (req, res) => {
  const { email, password } = account.parse(req.body)
  if (req.path.endsWith('signup'))
    return login(
      res,
      await createUser(profile.parse(req.body.profile), email, await bcrypt.hash(password, 12)),
    )
  const u = (await pool.query('select * from users where email=$1', [email])).rows[0]
  if (!u || !(await bcrypt.compare(password, u.password_hash)))
    fail('AUTH', 'Check your credentials.', 401)
  await login(res, u.id)
})
app.all('/mcp', limit(3000), mcp)
app.post('/api/logout', async (req, res) => {
  const c = await auth(req)
  await pool.query('delete from credentials where digest=$1', [c.digest])
  if (c.kind === 'web') res.clearCookie('twiggy')
  res.json({ ok: true })
})
app.get('/api/me', async (req, res) => {
  const c = await auth(req)
  res.json({
    profile: await saved(c.owner),
    csrf: c.kind === 'web' ? c.csrf : undefined,
    model: configured(),
  })
})
app.put('/api/profile', async (req, res) => {
  const { owner, kind } = await auth(req)
  if (kind !== 'web') fail('FORBIDDEN', 'Use your web profile.', 403)
  const p = profile.parse(req.body)
  await transaction(async (db) => {
    await lockCart(db, owner)
    await db.query('update profiles set data=$2,version=version+1 where owner=$1', [owner, p])
    await invalidate(db, owner)
    await db.query('update carts set version=version+1 where owner=$1', [owner])
  })
  res.json(p)
})
app.post('/api/reset-request', async (req, res) => {
  const { owner, kind } = await auth(req)
  if (kind !== 'web') fail('FORBIDDEN', 'Web session required.', 403)
  await transaction(async (db) => {
    await lockCart(db, owner)
    if ((await db.query('select 1 from lines where owner=$1', [owner])).rowCount)
      fail('NONEMPTY', 'Remove items first to end this request.')
    await invalidate(db, owner)
    await db.query("update carts set limits='{}',version=version+1 where owner=$1", [owner])
    await db.query(
      "update conversations set state=state-'pending'-'usual'-'ticket'-'options'-'history' where owner=$1",
      [owner],
    )
  })
  res.json({ ok: true })
})
app.post('/api/decline', async (req, res) => {
  const { owner } = await auth(req)
  await transaction(async (db) => {
    await lockCart(db, owner)
    await invalidate(db, owner)
  })
  res.json({ ok: true })
})
chatRoutes(app, port)
if (!hosted)
  setInterval(
    () => void tick().catch(() => console.warn('Simulator retry scheduled')),
    2000,
  ).unref()
app.post('/api/:tool', limit(600), async (req, res) => {
  const { owner } = await auth(req)
  const tool = req.params.tool as Tool
  if (!Object.hasOwn(inputs, tool)) fail('UNKNOWN', 'Unknown action.', 404)
  res.json(await call(owner, tool, req.body))
})
if (!hosted) app.use(express.static('dist'))
app.use(((e, req, res, _next) => {
  const err = explain(e)
  if (res.headersSent) {
    res.end()
    return
  }
  if (e.type === 'entity.parse.failed') {
    res.sendStatus(400)
    return
  }
  res.status(err.status).json({ code: err.code, message: err.message })
}) as ErrorRequestHandler)
export default app
if (!hosted) {
  app.listen(port, process.env.HOST || '127.0.0.1', () =>
    console.log('Twiggy listening on port', port),
  )
  setInterval(
    () => void pool.query('delete from credentials where expires<now()').catch(() => {}),
    3600000,
  ).unref()
}
