async function request(operation, name, payload) {
  let response
  try {
    response = await fetch('/api/ledger/' + operation + '/' + encodeURIComponent(name), {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-AgRen-Workspace': '1' },
      body: JSON.stringify(payload), cache: 'no-store',
    })
  } catch {
    throw new Error('La base de datos de la granja no está disponible. Inicia el espacio de trabajo local e inténtalo de nuevo.')
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Este espacio de trabajo necesita su servicio local de bitácora. Ejecuta npm start desde el repositorio de AgRen.')
  }
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'La bitácora no pudo completar esa solicitud.')
  return result.data
}
export const readLedger = (name, payload = {}) => request('read', name, payload)
export const writeLedger = (name, payload) => request('write', name, payload)
