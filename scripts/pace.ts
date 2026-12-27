import { setTimeout as delay } from 'node:timers/promises'
// Keep a rolling minute below Groq's free allowance and leave room for the UI.
export class Pace {
  history: { start: number; tokens: number }[] = []
  available = Infinity
  observedAt = 0
  capacity = 8000
  daily = 100
  count = 0
  blockedUntil = 0
  total = 0
  limitsHit = 0
  waitFor(now: number, reserve: number) {
    this.history = this.history.filter((x) => x.start > now - 62000)
    const last = this.history.at(-1)
    const room = Math.min(6800, this.capacity * 0.85)
    const used = this.history.reduce((acc, x) => acc + x.tokens, 0)
    const gap = last ? last.start + 8000 - now : 0
    const slow =
      used + reserve > room && this.history.length ? this.history[0].start + 62000 - now : 0
    const reset = this.available < reserve + 500 ? this.observedAt + 62000 - now : 0
    return Math.max(gap, slow, reset, this.blockedUntil - now, 0)
  }
  async before(bytes: number, signal: AbortSignal) {
    const reserve = Math.ceil(bytes / 2.5) + 700
    if (
      reserve > Math.min(6800, this.capacity * 0.85) ||
      this.daily < 4 ||
      this.total + reserve > 175000
    )
      throw Error('Quota reserve reached')
    let wait
    while ((wait = this.waitFor(Date.now(), reserve)) > 0) await delay(wait, undefined, { signal })
    this.history.push({ start: Date.now(), tokens: reserve })
    this.count++
    this.daily--
  }
  after(response: Response, tokens?: number) {
    const number = (s: string, f: number) => Number(response.headers.get('x-ratelimit-' + s) ?? f)
    this.capacity = number('limit-tokens', this.capacity)
    this.daily = number('remaining-requests', this.daily)
    this.available = number('remaining-tokens', Infinity)
    this.observedAt = Date.now()
    if (response.status === 429) {
      this.limitsHit++
      this.blockedUntil =
        Date.now() + 1000 * Math.max(65, Number(response.headers.get('retry-after')) || 0)
    }
    const last = this.history.at(-1)!
    if (tokens) last.tokens = tokens
    this.total += last.tokens
    console.log(
      'Groq',
      this.count,
      'HTTP',
      response.status,
      'tokens',
      tokens,
      'remaining TPM',
      this.available,
      'remaining daily requests',
      this.daily,
    )
  }
}
