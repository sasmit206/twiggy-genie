import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { configured, model, plan, watchLocalKey, type Usage } from '../src/provider'

const usage = (): Usage => ({ requests: 0, failures: 0, input: 0, output: 0, missing: false })
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('sends only the Groq credential to Groq and parses the tool call and usage', async () => {
  vi.stubEnv('GROQ_API_KEY', 'test-only-groq')
  const http = vi.fn(async (_url: string, _req: RequestInit) =>
    Response.json({
      usage: { prompt_tokens: 42, completion_tokens: 12 },
      choices: [
        {
          message: {
            tool_calls: [
              { function: { name: 'search_restaurants', arguments: '{"min_spice":4}' } },
            ],
          },
        },
      ],
    }),
  )
  vi.stubGlobal('fetch', http)
  const totals = usage()
  const proposal = await plan(
    [{ name: 'search_restaurants', inputSchema: { type: 'object' } }],
    [{ role: 'user', content: 'Spicy food' }],
    totals,
    AbortSignal.timeout(3000),
  )
  const [url, req] = http.mock.calls[0]
  expect(url).toBe('https://api.groq.com/openai/v1/chat/completions')
  expect(req.headers).toMatchObject({ Authorization: 'Bearer test-only-groq' })
  expect(JSON.parse(String(req.body))).toMatchObject({
    model,
    parallel_tool_calls: false,
    tool_choice: 'required',
    tools: [{ function: { name: 'search_restaurants' } }],
  })
  expect(proposal).toEqual({ name: 'search_restaurants', args: { min_spice: 4 } })
  expect(totals).toMatchObject({ requests: 1, input: 42, output: 12, failures: 0 })
})
it('leaves chat offline with a blank key and never sends a request', async () => {
  vi.stubEnv('GROQ_API_KEY', '  ')
  const http = vi.fn()
  vi.stubGlobal('fetch', http)
  expect(configured()).toBe(false)
  await expect(plan([], [], usage(), AbortSignal.timeout(3000))).rejects.toThrow('GROQ_API_KEY')
  expect(http).not.toHaveBeenCalled()
})
it('omits provider error details from client-facing errors', async () => {
  vi.stubEnv('GROQ_API_KEY', 'test-only-groq')
  vi.stubGlobal('fetch', async () => new Response('private diagnostic', { status: 401 }))
  const totals = usage()
  await expect(plan([], [], totals, AbortSignal.timeout(3000))).rejects.toThrow(
    /^Model request failed. Please retry.$/,
  )
  expect(totals).toMatchObject({ failures: 1, missing: true })
})

it('picks up a newly added local key and stops using a removed key', async () => {
  vi.stubEnv('GROQ_API_KEY', '')
  const dir = mkdtempSync(join(tmpdir(), 'twiggy-config-'))
  const file = join(dir, '.env')
  writeFileSync(file, 'GROQ_API_KEY=')
  const stop = watchLocalKey(file)
  try {
    await new Promise((resolve) => setTimeout(resolve, 100))
    writeFileSync(file, 'GROQ_API_KEY=test-only')
    await vi.waitFor(() => expect(configured()).toBe(true), { timeout: 3000 })
    writeFileSync(file, 'GROQ_API_KEY=')
    await vi.waitFor(() => expect(configured()).toBe(false), { timeout: 3000 })
  } finally {
    stop?.()
    unlinkSync(file)
    rmdirSync(dir)
  }
})
