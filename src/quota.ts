import { transaction, pool } from './db.js'
// Serverless instances share a budget. Reject excess chat traffic locally
// before it can consume the provider's remaining quota.
export const publicQuota = {
  async before(bytes: number) {
    if (bytes > 6000) throw Error('QUOTA: Please shorten your request or start a new one.')
    await transaction(async (db) => {
      const { calls, paused } = (
        await db.query(
          "select calls,paused_until>now() paused from provider_quota where provider='groq' for update",
        )
      ).rows[0]
      const day = (calls as Date[]).filter((d) => Date.now() - d.getTime() < 86400000)
      if (
        paused ||
        day.length >= 60 ||
        day.filter((d) => Date.now() - d.getTime() < 62000).length >= 4
      )
        throw Error(
          'QUOTA: Genie is taking a short break to stay within the Groq limit. Browse the menu or try again later.',
        )
      await db.query("update provider_quota set calls=$1 where provider='groq'", [
        [...day, new Date()],
      ])
    })
  },
  async after(response: Response) {
    const remaining = Number(response.headers.get('x-ratelimit-remaining-requests') ?? 100)
    const tpm = Number(response.headers.get('x-ratelimit-remaining-tokens') ?? 8000)
    if (remaining < 8 || tpm < 2000 || response.status === 429) {
      const ms =
        remaining < 8
          ? 3600000
          : Math.max(65000, Number(response.headers.get('retry-after') || 0) * 1000)
      await pool.query(
        "update provider_quota set paused_until=greatest(paused_until,$1) where provider='groq'",
        [new Date(Date.now() + ms)],
      )
    }
  },
}
