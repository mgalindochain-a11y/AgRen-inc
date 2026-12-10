import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

// One local Python process serializes ledger requests and keeps pandas warm.
function ledgerWorker(root) {
  let active
  let sequence = 0
  function start() {
    const python = join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')
    const child = spawn(python, ['-u', '-m', 'modules.farm.ledger_api'], {
      cwd: root, stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true,
    })
    const waiting = new Map()
    const worker = { child, waiting }
    active = worker
    function finish() {
      if (active === worker) active = undefined
      for (const respond of waiting.values()) {
        respond({ status: 503, error: 'The ledger service stopped. Check the Python setup and refresh the record before retrying.' })
      }
      waiting.clear()
    }
    createInterface({ input: child.stdout }).on('line', line => {
      try {
        const { id, ...result } = JSON.parse(line)
        waiting.get(id)?.(result)
        waiting.delete(id)
      } catch {
        child.kill()
        finish()
      }
    })
    child.once('error', finish)
    child.once('close', finish)
    child.stdin.on('error', finish)
    return worker
  }
  return {
    run(operation, name, payload) {
      const worker = active ?? start()
      const id = ++sequence
      return new Promise(resolve => {
        worker.waiting.set(id, resolve)
        worker.child.stdin.write(JSON.stringify({ id, operation, name, payload }) + '\n')
      })
    },
    close() { active?.child.stdin.end() },
  }
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function handler(worker, req, res) {
  const route = /^\/api\/ledger\/(read|write)\/([a-z][a-z0-9_-]{0,40})$/.exec(req.url)
  if (!route) return send(res, 404, { error: 'Unknown ledger endpoint.' })
  if (req.method !== 'POST') return send(res, 405, { error: 'This endpoint accepts POST.' })
  const host = req.headers.host || ''
  const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i
  const localClient = ['::1', '127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
  if (!localClient || !loopback.test(host) || req.headers['x-agren-workspace'] !== '1' ||
      (req.headers.origin && req.headers.origin !== 'http://' + host && req.headers.origin !== 'https://' + host)) {
    return send(res, 403, { error: 'Open the ledger from the local AgRen workspace.' })
  }
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    return send(res, 415, { error: 'Send a JSON farm record.' })
  }
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > 65536) return send(res, 413, { error: 'That farm record is too large.' })
    chunks.push(chunk)
  }
  let payload
  try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { return send(res, 400, { error: 'Invalid JSON record.' }) }
  const { status, ...result } = await worker.run(route[1], route[2], payload)
  send(res, status, result)
}

export function nativeLedger() {
  function attach(server) {
    const worker = ledgerWorker(server.config.root)
    server.httpServer?.once('close', () => worker.close())
    server.middlewares.use((req, res, next) => {
      if (!req.url?.startsWith('/api/ledger/')) return next()
      handler(worker, req, res).catch(() => {
        if (!res.headersSent) send(res, 503, { error: 'The ledger service is unavailable.' })
      })
    })
  }
  return { name: 'agren-local-ledger', configureServer: attach, configurePreviewServer: attach }
}
