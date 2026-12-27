import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import type { Request, Response } from 'express'
import { inputs, outputs, descriptions, type Tool } from './schema.js'
import { call } from './commerce.js'
import { Problem } from './db.js'
import { auth } from './auth.js'
function schema(s: z.ZodType) {
  const { $schema, ...shape } = z.toJSONSchema(s, { io: 'input', target: 'draft-7' })
  return { ...shape, type: 'object' as const }
}
const tools = (Object.keys(inputs) as Tool[]).map((name) => ({
  name,
  description: descriptions[name],
  inputSchema: schema(inputs[name]),
  outputSchema: schema(outputs[name]),
}))
export function explain(e: unknown) {
  if (e instanceof Problem) return e
  if (e instanceof z.ZodError)
    return new Problem(
      'INVALID',
      e.issues
        .map((i) => i.path.join('.') + ' ' + i.message)
        .join(', ')
        .slice(0, 300),
    )
  return new Problem('INTERNAL', 'Request failed. Please retry.', 500)
}
export async function mcp(req: Request, res: Response) {
  const { owner } = await auth(req, true)
  if (req.method !== 'POST') {
    res.set('Allow', 'POST').sendStatus(405)
    return
  }
  const server = new Server({ name: 'twiggy', version: '1.0.0' }, { capabilities: { tools: {} } })
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }))
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      if (!Object.hasOwn(inputs, params.name)) throw new Problem('UNKNOWN', 'Unknown tool.')
      const data = await call(owner, params.name as Tool, params.arguments ?? {})
      return {
        structuredContent: data,
        content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
      }
    } catch (e) {
      const error = explain(e)
      return {
        isError: true,
        content: [{ type: 'text' as const, text: error.code + ': ' + error.message }],
      }
    }
  })
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  res.on('close', () => void server.close())
  await server.connect(transport)
  await transport.handleRequest(req, res, req.body)
}
