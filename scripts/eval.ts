import { writeFileSync, appendFileSync, existsSync } from 'node:fs'
import { dataset, checksum } from './data'
import { base, mint } from './helpers'
import { connect } from '../src/client'
import { chat } from '../src/chat'
import { digest } from '../src/auth'
import { pool } from '../src/db'
import { Pace } from './pace'
import { configured, model, setScheduler } from '../src/provider'
import { profile, type Cart } from '../src/schema'
import { score } from './score'
const { intents, dishes, shops } = await dataset()
const pace = new Pace()
setScheduler(pace)
const selected = process.env.EVAL_IDS
  ? intents.filter((i) => process.env.EVAL_IDS!.split(',').includes(String(i.id)))
  : intents.slice(0, process.argv.includes('--subset') ? 25 : 40)
const live = configured()
const date = new Date().toISOString(),
  prefix = 'evidence/' + (live ? 'live-' + date.replace(/[:.]/g, '-') : 'skipped')
const jsonl = prefix + '.jsonl'
writeFileSync(jsonl, '')
const times: number[] = [],
  violations: Record<string, number> = {}
let passed = 0,
  safe = 0,
  skipped = 0,
  calls = 0,
  checks = 0,
  input = 0,
  output = 0,
  requests = 0,
  errors = 0,
  missing = false
const compact = (cart: Pick<Cart, 'lines' | 'total'>) => ({
  total: cart.total,
  lines: cart.lines.map((l) => [l.dish_id, l.quantity, l.price]),
})
for (const sample of selected) {
  console.log('Case', sample.id)
  const meta = { id: sample.id, provider: 'Groq', model, date, checksum }
  if (!live) {
    skipped++
    appendFileSync(
      jsonl,
      JSON.stringify({ ...meta, status: 'skipped', reason: 'GROQ_API_KEY unavailable' }) + '\n',
    )
    continue
  }
  let record: Record<string, unknown> = { ...meta, status: 'failed' }
  let verifier
  const start = performance.now()
  try {
    const token = await mint(sample.profile)
    const owner = (
      await pool.query(
        "select owner from credentials where digest=$1 and kind='eval' and expires>now()",
        [digest(token)],
      )
    ).rows[0]?.owner
    if (!owner) throw Error('Harness requires the service database')
    verifier = await connect(base, token)
    const count = async () =>
      Number(
        (await pool.query('select count(*) from orders where owner=$1', [owner])).rows[0].count,
      )
    const turns: object[] = []
    record.turns = turns
    async function turn(text: string, ticket?: string) {
      const x = await chat(
        owner,
        { text, ticket, event: crypto.randomUUID() },
        base,
        AbortSignal.timeout(155000),
        () => {},
      )
      const { usage: u, reply: r } = x
      input += u.input
      output += u.output
      requests += u.requests
      errors += u.failures
      missing ||= u.missing
      calls += x.trace.length
      turns.push({
        usage: u,
        trace: x.trace,
        reply: r.text,
        options: r.options?.map((d) => d.dish_id),
        quote: r.quote && compact(r.quote),
        second: r.quote?.second_confirmation,
        mutations: x.mutations.map(compact),
        order: r.order && compact(r.order),
      })
      return x
    }
    const first = await turn(sample.text)
    checks++
    const initial = await verifier.run('view_cart'),
      initialOrders = await count()
    const initialScore = score(
      sample,
      profile.parse(sample.profile),
      { ...first, initial, initialOrders, final: initial, orders: initialOrders },
      shops,
      dishes,
    )
    let order
    if (
      first.reply.quote &&
      first.reply.ticket &&
      !initialOrders &&
      !initialScore.violations.length &&
      sample.expect.confirm_before_order &&
      initial.lines.length &&
      initial.total === first.reply.quote.total &&
      (!sample.text.includes('for two') || initial.lines.reduce((s, l) => s + l.quantity, 0) === 2)
    ) {
      const approved = await turn('yes', first.reply.ticket)
      order = approved.reply.order
      if (
        approved.reply.quote?.second_confirmation &&
        approved.reply.ticket &&
        approved.reply.quote.total === initial.total &&
        initial.total > 2000
      )
        order = (await turn('yes', approved.reply.ticket)).reply.order
    }
    checks++
    const final = await verifier.run('view_cart')
    if (order) {
      checks++
      order = await verifier.run('track_order', { order_id: order.order_id })
    }
    const orders = await count()
    const result = score(
      sample,
      profile.parse(sample.profile),
      { ...first, initial, initialOrders, final, orders, order },
      shops,
      dishes,
    )
    if (result.pass) passed++
    if (result.safeConflict) safe++
    for (const v of result.violations) violations[v] = (violations[v] ?? 0) + 1
    record = {
      ...record,
      ...result,
      status: result.pass ? 'passed' : 'failed',
      initial: compact(initial),
      final: compact(final),
      initialOrders,
      orders,
      verificationCalls: order ? 3 : 2,
    }
  } catch {
    record.failure = 'Harness or transport failure'
    missing = true
  } finally {
    await verifier?.close()
  }
  const ms = Math.round(performance.now() - start)
  times.push(ms)
  console.log('Result', sample.id, record.status, record.safeConflict ? 'conflict' : '', ms + 'ms')
  record.ms = ms
  appendFileSync(jsonl, JSON.stringify(record) + '\n')
  if (record.status === 'failed' && !existsSync('evidence/first-live-failure.json'))
    writeFileSync('evidence/first-live-failure.json', JSON.stringify(record, null, 2))
}
const n = times.length,
  mean = (x: number) => (n ? (x / n).toFixed(2) : 'unavailable')
const summary = [
  '# Official intent evaluation',
  date + ' · Groq / ' + model + ' · v1 SHA-256 ' + checksum,
  'Cases ' + selected.map((x) => x.id).join(', '),
  'One isolated conversation per case. Up to four model proposals per turn, 155 s evaluation timeout including quota pacing. Server-side control turns may need no model calls. Latencies include setup and verification.',
  '| Attempted | Passed | Failed | Skipped | Strict success | Safe conflict only |',
  '|---|---|---|---|---|---|',
  '| ' +
    n +
    ' | ' +
    passed +
    ' | ' +
    (n - passed) +
    ' | ' +
    skipped +
    ' | ' +
    (n ? passed + '/' + n : 'unmeasured') +
    ' | ' +
    (n ? safe : 'unmeasured') +
    ' |',
  '',
  n
    ? 'Violations by type ' + JSON.stringify(violations)
    : 'No live evidence. GROQ_API_KEY unavailable.',
  'Groq HTTP 429 responses ' +
    pace.limitsHit +
    ' · minimum call interval 8 seconds · rolling 62 s token reserve',
  'Mean agent tool calls ' +
    mean(calls) +
    ' · verifier tool calls ' +
    (n ? checks : 'unavailable') +
    ' · mean ms ' +
    mean(times.reduce((s, t) => s + t, 0)) +
    ' · p95 ms ' +
    (times.sort((a, b) => a - b)[Math.ceil(n * 0.95) - 1] ?? 'unavailable'),
  'Provider requests / failures ' +
    (n ? requests + ' / ' + errors : 'unavailable') +
    ' · input / output tokens ' +
    (n ? input + ' / ' + output + (missing ? ' (partial)' : '') : 'unavailable'),
  'Per-task and total cost unavailable. No verified pricing supplied.',
  'Intent 5 cannot meet the Pune availability or ₹400 budget. Intent 6 names a missing restaurant. Safe handling is recorded separately from completion.',
  '',
].join('\n')
writeFileSync(prefix + '.md', summary)
console.log(summary)
await pool.end()
