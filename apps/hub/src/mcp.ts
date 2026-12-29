/**
 * The Model Context Protocol over HTTP, as much of it as a few tools need. It speaks the current
 * version (2026-07-28: every request stands alone) and the ones before it, which start with `initialize`.
 * https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http
 */
export type Tool = {
  name: string
  title: string
  description: string
  inputSchema: Record<string, unknown>
  readOnly?: boolean
}

export type ToolResult = { text: string; isError?: boolean }

export type McpServer = {
  name: string
  version: string
  instructions: string
  tools: readonly Tool[]
  call(name: string, args: Record<string, unknown>): Promise<ToolResult> | ToolResult
}

export type McpReply = { status: number; body: unknown | null }

const MODERN = '2026-07-28'
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26']
const META = 'io.modelcontextprotocol/'

const NOT_FOUND = -32601
const INVALID = -32600
const BAD_PARAMS = -32602
const HEADER_MISMATCH = -32020
const UNSUPPORTED_VERSION = -32022

type Id = string | number
type Json = Record<string, unknown>

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Header values that aren't plain ASCII come as `=?base64?…?=`. */
function decoded(value: string): string {
  const encoded = /^=\?base64\?(.*)\?=$/.exec(value)
  return encoded ? Buffer.from(encoded[1]!, 'base64').toString('utf8') : value
}

export async function answerMcp(server: McpServer, headers: Headers, body: unknown): Promise<McpReply> {
  const fail = (status: number, id: Id | undefined, code: number, message: string, data?: unknown): McpReply => ({
    status,
    body: { jsonrpc: '2.0', ...(id === undefined ? {} : { id }), error: { code, message, ...(data === undefined ? {} : { data }) } },
  })

  if (!isObject(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string') return fail(400, undefined, INVALID, 'Not a JSON-RPC request')
  const { method } = body
  const id = typeof body.id === 'string' || typeof body.id === 'number' ? body.id : undefined
  // A notification wants no answer.
  if (id === undefined) return { status: 202, body: null }

  const params = isObject(body.params) ? body.params : {}
  const meta = isObject(params._meta) ? params._meta : {}
  const inBody = meta[`${META}protocolVersion`]
  const inHeader = headers.get('mcp-protocol-version')
  const modern = inBody !== undefined || inHeader === MODERN || (inHeader !== null && !LEGACY.includes(inHeader))

  if (modern) {
    const version = inBody ?? inHeader
    if (version !== MODERN) {
      return fail(400, id, UNSUPPORTED_VERSION, 'Unsupported protocol version', { supported: [MODERN, ...LEGACY], requested: version })
    }
    // The headers repeat what's in the body, and have to agree with it.
    const name = method === 'tools/call' ? params.name : undefined
    const wrong =
      inHeader !== inBody ? 'MCP-Protocol-Version'
      : headers.get('mcp-method') !== method ? 'Mcp-Method'
      : name !== undefined && decoded(headers.get('mcp-name') ?? '') !== name ? 'Mcp-Name'
      : null
    if (wrong) return fail(400, id, HEADER_MISMATCH, `Header mismatch: ${wrong} doesn't match the body`)
  }

  const ok = (result: Json, cached = false): McpReply => ({
    status: 200,
    body: {
      jsonrpc: '2.0',
      id,
      result: modern
        ? {
            resultType: 'complete',
            ...result,
            ...(cached ? { ttlMs: 3_600_000, cacheScope: 'private' } : {}),
            _meta: { [`${META}serverInfo`]: { name: server.name, version: server.version } },
          }
        : result,
    },
  })

  switch (method) {
    case 'server/discover':
      return ok({ supportedVersions: [MODERN, ...LEGACY], capabilities: { tools: {} }, instructions: server.instructions }, true)

    case 'initialize': {
      const wanted = params.protocolVersion
      return ok({
        protocolVersion: typeof wanted === 'string' && LEGACY.includes(wanted) ? wanted : LEGACY[0],
        capabilities: { tools: {} },
        serverInfo: { name: server.name, version: server.version },
        instructions: server.instructions,
      })
    }

    case 'ping':
      return ok({})

    case 'tools/list':
      return ok(
        {
          tools: server.tools.map(({ name, title, description, inputSchema, readOnly }) => ({
            name,
            title,
            description,
            inputSchema,
            annotations: { readOnlyHint: readOnly ?? false, destructiveHint: false, openWorldHint: false },
          })),
        },
        true,
      )

    case 'tools/call': {
      const { name } = params
      if (typeof name !== 'string' || !server.tools.some((t) => t.name === name)) return fail(200, id, BAD_PARAMS, 'There is no such tool')
      const result = await server.call(name, isObject(params.arguments) ? params.arguments : {})
      return ok({ content: [{ type: 'text', text: result.text }], isError: result.isError ?? false })
    }

    default:
      return fail(modern ? 404 : 200, id, NOT_FOUND, 'Method not found')
  }
}
