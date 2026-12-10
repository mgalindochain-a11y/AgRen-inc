import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const { values } = parseArgs({ options: {
  'planner-port': { type: 'string', default: '5173' },
  // Older launch commands assigned a second port to the embedded application.
  'ledger-port': { type: 'string' },
} })
if (values['ledger-port']) console.info('The native ledger now runs on the workspace port.')
const port = Number(values['planner-port'])
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Choose a valid workspace port.')
const python = join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
if (!existsSync(python)) throw new Error('Install the Python and Node dependencies in README.md before starting the farm workspace.')

const server = await createServer({
  root, cacheDir: 'node_modules/.vite-agren-' + port,
  server: { host: '127.0.0.1', port, strictPort: true },
})
try {
  await server.listen()
  console.log('AgRen workspace: http://localhost:' + port)
} catch (error) {
  await server.close()
  throw error
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => server.close())
