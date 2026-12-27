import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import type { Express } from 'express'
import { rateLimit } from 'express-rate-limit'
import { respond, type Trace, type State, type Reply } from './agent.js'
import { configured, plan, type Usage } from './provider.js'
import { interpret } from './policy.js'
import { auth, digest, issue, saved } from './auth.js'
import { pool, transaction, fail } from './db.js'
import { connect } from './client.js'
import { type Cart } from './schema.js'
import { call, invalidate, lockCart } from './commerce.js'
import { tighter } from './limits.js'
const message = z.strictObject({
  text: z.string().max(600),
  ticket: z.uuid().optional(),
  preview: z.boolean().optional(),
  event: z.uuid(),
})
type Conversation = State & { ticket?: string; events?: string[]; version?: number }
export async function chat(
  owner: string,
  body: unknown,
  base: string,
  signal: AbortSignal,
  emit: (e: Trace) => void,
) {
  const msg = message.parse(body)
  const trace: Trace[] = [],
    mutations: Cart[] = []
  const usage: Usage = { requests: 0, failures: 0, input: 0, output: 0, missing: false }
  const db = await pool.connect()
  // One in-flight turn per owner, even across multiple browser tabs.
  try {
    if (
      !(await db.query('select pg_try_advisory_lock(hashtextextended($1,0)) ok', [owner])).rows[0]
        .ok
    )
      fail('BUSY', 'Finish the previous turn first.', 409)
    const state: Conversation = (
      await db.query('select state from conversations where owner=$1', [owner])
    ).rows[0].state
    if (state.events?.includes(msg.event)) fail('DUPLICATE', 'Already received this message.', 409)
    state.events = [...(state.events || []), msg.event].slice(-60)
    const intent = interpret(msg.text)
    if (
      (intent.limits.max_total !== undefined &&
        (intent.limits.max_total < 1 || intent.limits.max_total > 1000000)) ||
      (intent.limits.max_eta_minutes !== undefined &&
        (intent.limits.max_eta_minutes < 1 || intent.limits.max_eta_minutes > 1000000))
    )
      fail('INVALID', 'Choose a positive budget and deadline within range.')
    const approved = Boolean(
      state.ticket && state.ticket === msg.ticket && intent.yes && !msg.preview,
    )
    const internal = approved ? (state.pending?.confirmation_id ?? state.usual) : undefined
    delete state.ticket
    await transaction(async (tx) => {
      const c = await lockCart(tx, owner)
      if (!approved) {
        await invalidate(tx, owner)
        delete state.pending
        delete state.usual
      }
      if (!intent.unclear && !intent.no && Object.keys(intent.limits).length) {
        const next = tighter(c.limits, intent.limits)
        if (!isDeepStrictEqual(c.limits, next))
          await tx.query('update carts set limits=$2,version=version+1 where owner=$1', [
            owner,
            next,
          ])
      }
      await tx.query('update conversations set state=$2 where owner=$1', [
        owner,
        { ...state, pending: undefined, usual: undefined },
      ])
    })
    const p = await saved(owner)
    const usual = p.memory
      ? (
          await db.query(
            "select (l.snapshot->>'restaurant_id')||'/'||l.dish_id choice from orders o join order_lines l on l.order_id=o.id where o.owner=$1 and o.status='DELIVERED' group by 1 order by count(*) desc,max(o.created) desc,1 limit 1",
            [owner],
          )
        ).rows[0]?.choice
      : undefined
    const { token } = await issue(owner, 'agent', db)
    let reply: Reply
    let remote
    try {
      remote = await connect(base, token, signal)
      reply = await respond(
        {
          remote,
          state,
          p,
          usual,
          signal,
          trace: (t) => {
            trace.push(t)
            emit(t)
          },
          usage,
          mutations,
          planner: configured() ? plan : undefined,
        },
        { ...msg, ticket: internal },
      )
    } catch (e) {
      delete state.pending
      delete state.usual
      const reason = (e as Error).message
      reply = {
        text: /^(QUOTA|BUDGET|DIET|ALLERGEN|CLOSED|PRICE|UNKNOWN|MIXED|SPICE|ETA|LOCATION|STALE|EMPTY|INVALID|MISSING|QUANTITY|LATE): /.test(
          reason,
        )
          ? reason
          : 'Connection or model request failed. Check your cart and retry.',
      }
    } finally {
      await remote?.close()
      await db.query('delete from credentials where digest=$1', [digest(token)])
    }
    if (reply.quote || state.usual) reply.ticket = state.ticket = randomUUID()
    if (state.pending) reply.revision = digest(state.pending.confirmation_id)
    state.history = [...(state.history ?? []), msg.text].slice(-4)
    await db.query('update conversations set state=$2 where owner=$1', [owner, state])
    return { reply, trace, usage, mutations }
  } finally {
    await db.query('select pg_advisory_unlock(hashtextextended($1,0))', [owner])
    db.release()
  }
}
export function chatRoutes(app: Express, port: number) {
  app.post('/api/chat', rateLimit({ windowMs: 60000, limit: 30 }), async (req, res) => {
    const c = await auth(req)
    if (c.kind !== 'web') fail('FORBIDDEN', 'Web session required.', 403)
    message.parse(req.body)
    const controller = new AbortController()
    res.on('close', () => controller.abort())
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45000)])
    res.type('application/x-ndjson').set('X-Accel-Buffering', 'no')
    // Never forward the scoped credential to a request-supplied Host.
    const base = process.env.VERCEL
      ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL
      : 'http://127.0.0.1:' + port
    const { reply } = await chat(c.owner, req.body, base, signal, (trace) =>
      res.write(JSON.stringify({ trace }) + '\n'),
    )
    res.end(JSON.stringify({ reply }) + '\n')
  })
  app.get('/api/events', async (req, res) => {
    const c = await auth(req)
    if (c.kind !== 'web') fail('FORBIDDEN', 'Web session required.', 403)
    res.set({
      'Content-Type': 'text/event-stream',
      'X-Accel-Buffering': 'no',
      Connection: 'keep-alive',
    })
    res.flushHeaders()
    // End cleanly before the function deadline. EventSource reconnects and catches up.
    const reconnect = process.env.VERCEL ? setTimeout(() => res.end(), 48000) : undefined
    let last = '',
      closed = false
    res.on('close', () => {
      if (reconnect) clearTimeout(reconnect)
      closed = true
    })
    async function refresh() {
      try {
        await auth(req)
        const ids = (
          await pool.query('select id from orders where owner=$1 order by created desc limit 8', [
            c.owner,
          ])
        ).rows
        const orders = await Promise.all(
          ids.map((o) => call(c.owner, 'track_order', { order_id: o.id })),
        )
        const version = (
          await pool.query(
            'select version,(select id from quotes where owner=$1 and active and expires>now()) quote from carts where owner=$1',
            [c.owner],
          )
        ).rows[0]
        const data = JSON.stringify({
          orders,
          version: version.version,
          active: Boolean(version.quote),
          revision: version.quote ? digest(version.quote) : null,
        })
        res.write(last === data ? ': keepalive\n\n' : 'data: ' + data + '\n\n')
        last = data
        if (!closed) setTimeout(refresh, 1500).unref()
      } catch {
        res.end()
      }
    }
    await refresh()
  })
}
// Materialize due transitions even when no client is connected.
export async function tick() {
  const active = await pool.query(
    "select id,owner from orders where status not in ('DELIVERED','CANCELLED') order by created limit 100",
  )
  for (const o of active.rows) await call(o.owner, 'track_order', { order_id: o.id })
}
