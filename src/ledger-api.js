async function request(operation, name, payload) {
  let response
  try {
    response = await fetch('/api/ledger/' + operation + '/' + encodeURIComponent(name), {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-AgRen-Workspace': '1' },
      body: JSON.stringify(payload), cache: 'no-store',
    })
  } catch {
    throw new Error('The farm database is unavailable. Start the local workspace and try again.')
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('This workspace needs its local ledger service. Run npm start from the AgRen repository.')
  }
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'The ledger could not complete that request.')
  return result.data
}
export const readLedger = (name, payload = {}) => request('read', name, payload)
export const writeLedger = (name, payload) => request('write', name, payload)
