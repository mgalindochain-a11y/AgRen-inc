import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const python = join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')

function readPort(value, name) {
  const port = Number(value)
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw new Error(`--${name} must be an integer between 1 and 65535.`)
  }
  return port
}

async function startWorkspace() {
  const { values } = parseArgs({ options: {
    'planner-port': { type: 'string', default: '5173' },
    'ledger-port': { type: 'string', default: '8517' },
  } })
  const plannerPort = readPort(values['planner-port'], 'planner-port')
  const ledgerPort = readPort(values['ledger-port'], 'ledger-port')
  if (plannerPort === ledgerPort) throw new Error('Choose separate ports for the planner and ledger.')
  if (!existsSync(python)) throw new Error('Create .venv and install the Python requirements as described in README.md.')

  const plannerUrl = `http://localhost:${plannerPort}`
  const ledgerUrl = `http://localhost:${ledgerPort}`
  process.env.VITE_LEDGER_URL = ledgerUrl
  const planner = await createServer({
    root,
    cacheDir: `node_modules/.vite-agren-${plannerPort}`,
    server: { host: '127.0.0.1', port: plannerPort, strictPort: true },
  })
  try {
    await planner.listen()
  } catch (error) {
    await planner.close()
    throw error
  }

  const ledger = spawn(python, [
    '-m', 'streamlit', 'run', 'app.py', '--server.address=127.0.0.1',
    `--server.port=${ledgerPort}`, '--server.headless=true', '--browser.gatherUsageStats=false',
  ], { cwd: root, env: { ...process.env, AGREN_PLANNER_URL: plannerUrl }, stdio: 'inherit' })

  let stopping = false
  async function stop(code) {
    if (stopping) return
    stopping = true
    process.exitCode = code
    if (ledger.exitCode === null && ledger.signalCode === null) {
      ledger.kill('SIGTERM')
      const forceStop = setTimeout(() => ledger.kill('SIGKILL'), 5000)
      forceStop.unref()
      ledger.once('close', () => clearTimeout(forceStop))
    }
    await planner.close()
  }
  process.once('SIGINT', () => stop(130))
  process.once('SIGTERM', () => stop(143))
  ledger.once('error', error => {
    console.error(error.message)
    stop(1)
  })
  ledger.once('close', (code, signal) => stop(code ?? (signal === 'SIGINT' ? 130 : 1)))
  console.log(`AgRen planner: ${plannerUrl}\nFarm ledger: ${ledgerUrl}`)
}

startWorkspace().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
