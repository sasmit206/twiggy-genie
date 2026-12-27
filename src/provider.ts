import 'dotenv/config'
import { parse } from 'dotenv'
import { watchFile, unwatchFile, readFileSync } from 'node:fs'
import type { Remote } from './client.js'
import { z } from 'zod'
export type Usage = {
  requests: number
  failures: number
  input: number
  output: number
  missing: boolean
  errorCode?: string
}
export type Planner = (
  tools: Remote['tools'],
  messages: unknown[],
  usage: Usage,
  signal: AbortSignal,
) => Promise<{ name: string; args: Record<string, unknown> }>
export const configured = () => Boolean(process.env.GROQ_API_KEY?.trim())
// Allow first-time setup while the local app is already running.
// Never replace a key supplied at startup or watch production secrets.
export function watchLocalKey(path = '.env') {
  if (process.env.NODE_ENV === 'production' || configured()) return
  const reload = () => {
    try {
      process.env.GROQ_API_KEY = parse(readFileSync(path)).GROQ_API_KEY ?? ''
    } catch {
      delete process.env.GROQ_API_KEY
    }
  }
  watchFile(path, { interval: 750, persistent: false }, reload)
  return () => unwatchFile(path, reload)
}
export const model = process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-20b'
type Scheduler = {
  before(bytes: number, signal: AbortSignal): Promise<void>
  after(response: Response, tokens?: number): void
}
let scheduler: Scheduler | undefined
export function setScheduler(s: Scheduler) {
  scheduler = s
}
export const plan: Planner = async (tools, messages, usage, signal) => {
  const key = process.env.GROQ_API_KEY?.trim()
  if (!key) throw Error('GROQ_API_KEY is missing on the server.')
  const body = JSON.stringify({
    model,
    messages,
    parallel_tool_calls: false,
    tool_choice: 'required',
    max_completion_tokens: 512,
    ...(model.startsWith('openai/gpt-oss-')
      ? { reasoning_effort: 'low', include_reasoning: false }
      : {}),
    tools: tools.map((t) => ({
      type: 'function',
      function: { name: t.name, description: t.description, parameters: t.inputSchema },
    })),
  })
  await scheduler?.before(Buffer.byteLength(body), signal)
  usage.requests++
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      body: body,
    })
    if (!response.ok) await scheduler?.after(response)
    if (!response.ok) {
      const info = await response.json().catch(() => null)
      if (
        [
          'tool_use_failed',
          'invalid_request_error',
          'model_not_found',
          'rate_limit_exceeded',
        ].includes(info?.error?.code)
      )
        usage.errorCode = info.error.code
      throw Error('Provider unavailable')
    }
    const data = await response.json()
    await scheduler?.after(response, data.usage?.total_tokens)
    if (data.usage) {
      usage.input += data.usage.prompt_tokens
      usage.output += data.usage.completion_tokens
    } else usage.missing = true
    const fn = data.choices[0].message.tool_calls[0].function
    return {
      name: z.string().parse(fn.name),
      args: z.record(z.string(), z.unknown()).parse(JSON.parse(fn.arguments)),
    }
  } catch {
    usage.missing = true
    usage.failures++
    throw Error('Model request failed. Please retry.')
  }
}
