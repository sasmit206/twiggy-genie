import 'dotenv/config'
import { connect } from '../src/client'
export const origin = (s?: string) => new URL(!s || s === '/' ? 'http://127.0.0.1:3000' : s).origin
export const base = origin(process.env.TWIGGY_TEST_ORIGIN || process.env.BASE_URL)
export async function mint(p: object) {
  const response = await fetch(base + '/api/eval/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(p),
  })
  if (!response.ok) throw Error('Token HTTP ' + response.status)
  return (await response.json()).token as string
}
export const fresh = async (p: object) => connect(base, await mint(p))
