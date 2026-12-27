import type { Remote } from './client'
import { z } from 'zod'
export type Usage = {
  requests: number
  failures: number
  input: number
  output: number
  missing: boolean
}
export type Planner = (
  tools: Remote['tools'],
  messages: unknown[],
  usage: Usage,
  signal: AbortSignal,
) => Promise<{ name: string; args: Record<string, unknown> }>
export const model = process.env.OPENAI_MODEL || 'gpt-4.1-mini'
export const plan: Planner = async (tools, messages, usage, signal) => {
  usage.requests++
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal,
      headers: {
        Authorization: 'Bearer ' + process.env.OPENAI_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages,
        parallel_tool_calls: false,
        tool_choice: 'required',
        max_completion_tokens: 350,
        tools: tools.map((t) => ({
          type: 'function',
          function: { name: t.name, description: t.description, parameters: t.inputSchema },
        })),
      }),
    })
    if (!response.ok) throw Error('Provider unavailable')
    const data = await response.json()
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
