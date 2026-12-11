export function escape(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

export function options(values, selected) {
  return values.map(([value, label]) => `<option value="${escape(value)}" ${value === selected ? 'selected' : ''}>${escape(label)}</option>`).join('')
}

export function openForm(title, fields, buttonText, onSubmit) {
  const opener = document.activeElement
  const dialog = document.createElement('dialog')
  dialog.className = 'op-dialog'
  const titleId = 'op-title-' + crypto.randomUUID()
  dialog.setAttribute('aria-labelledby', titleId)
  dialog.innerHTML = `<form><div class="op-dialog-head"><h2 id="${titleId}" class="section-title">${title}</h2>
    <button type="button" class="op-x" data-dismiss aria-label="Cerrar diálogo">×</button></div>
    <div class="op-fields">${fields}</div><p class="op-error" role="alert" hidden></p>
    <div class="op-dialog-footer"><button type="button" data-dismiss class="secondary-btn">Cancelar</button>
    <button type="submit" class="primary-btn">${buttonText}</button></div></form>`
  document.body.append(dialog)
  for (const button of dialog.querySelectorAll('[data-dismiss]')) button.onclick = () => dialog.close()
  dialog.addEventListener('close', () => {
    dialog.remove()
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
  })
  const form = dialog.querySelector('form')
  for (const select of form.querySelectorAll('label > select')) {
    select.setAttribute('aria-label', select.parentElement.firstChild.textContent.trim())
  }
  let saving = false
  dialog.addEventListener('cancel', event => { if (saving) event.preventDefault() })
  form.onsubmit = async event => {
    event.preventDefault()
    if (saving) return
    for (const input of form.querySelectorAll('input[type="text"], textarea')) input.value = input.value.trim()
    if (!form.reportValidity()) return
    const message = form.querySelector('.op-error')
    const controls = form.querySelectorAll('button')
    const submit = form.querySelector('[type="submit"]')
    saving = true
    message.hidden = true
    controls.forEach(control => { control.disabled = true })
    let stale = false
    try {
      const saved = await onSubmit(new FormData(form))
      if (saved === false) {
        stale = true
        message.textContent = 'Cierra este formulario y vuelve a abrir el registro más reciente antes de intentarlo de nuevo.'
        message.hidden = false
        return
      }
      dialog.close()
    } catch (error) {
      message.textContent = error.message || 'No se pudieron guardar los cambios. Inténtalo de nuevo.'
      message.hidden = false
    } finally {
      saving = false
      controls.forEach(control => { control.disabled = false })
      submit.disabled = stale
    }
  }
  dialog.showModal()
  form.querySelector('input, select, textarea')?.focus()
  return form
}
