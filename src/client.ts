import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { outputs, type Tool, type Result } from './schema.js'
export async function connect(base: string, token: string, signal?: AbortSignal) {
  const client = new Client({ name: 'twiggy-sdk-client', version: '1.0.0' })
  const transport = new StreamableHTTPClientTransport(new URL('/mcp', base), {
    requestInit: { headers: { Authorization: 'Bearer ' + token } },
  })
  await client.connect(transport, { timeout: 10000, signal })
  const { tools } = await client.listTools({}, { timeout: 10000, signal })
  async function run<T extends Tool>(
    name: T,
    args: Record<string, unknown> = {},
  ): Promise<Result<T>> {
    const r = await client.callTool({ name, arguments: args }, undefined, {
      timeout: 10000,
      signal,
    })
    const content = r.content as { text: string }[]
    if (r.isError) throw Error(content[0].text)
    return outputs[name].parse(r.structuredContent) as Result<T>
  }
  return { tools, run, close: () => client.close() }
}
export type Remote = Awaited<ReturnType<typeof connect>>
