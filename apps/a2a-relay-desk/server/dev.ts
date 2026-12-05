import { startA2AServer } from './http.ts'

const port = Number(process.env.A2A_PORT ?? 46210)
const agents = startA2AServer(port)
process.env.A2A_PORT = String(agents.port)

const { createServer } = await import('vite')
const ui = await createServer()
await ui.listen()
const local = ui.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5198'
console.log(`Relay desk ${local}`)
console.log(`A2A agents http://127.0.0.1:${agents.port}`)

async function shutdown() {
  await ui.close()
  agents.stop(true)
  process.exit(0)
}

process.on('SIGINT', () => {
  void shutdown()
})
process.on('SIGTERM', () => {
  void shutdown()
})
