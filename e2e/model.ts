import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/** A stand-in for an AI model's server, like Ollama or OpenRouter. Playwright runs on Node, so it's Node's. */
export class FakeModel {
  readonly keys: (string | undefined)[] = []
  url = ''
  private readonly server: Server
  private readonly names: string[]
  private readonly key: string | null

  constructor(names: string[], key: string | null = null) {
    this.names = names
    this.key = key
    this.server = createServer((req, res) => {
      let body = ''
      req.on('data', (d) => (body += d))
      req.on('end', () => {
        this.keys.push(req.headers.authorization)
        const say = (status: number, value: unknown) => {
          res.writeHead(status, { 'content-type': 'application/json' })
          res.end(JSON.stringify(value))
        }
        if (this.key && req.headers.authorization !== `Bearer ${this.key}`) return say(401, {})
        if (req.url === '/v1/models') return say(200, { data: this.names.map((id) => ({ id })) })
        const { model } = JSON.parse(body) as { model: string }
        if (!this.names.includes(model)) return say(404, {})
        say(200, { choices: [{ message: { content: JSON.stringify({ question: 'Кой от вас говори на растенията си?' }) }, finish_reason: 'stop' }] })
      })
    })
  }

  async start(): Promise<this> {
    await new Promise<void>((done) => this.server.listen(0, '127.0.0.1', done))
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}/v1`
    return this
  }

  stop(): void {
    this.server.close()
    this.server.closeAllConnections()
  }
}
