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
    <button type="button" class="op-x" data-dismiss aria-label="Close dialog">×</button></div>
    <div class="op-fields">${fields}</div><p class="op-error" role="alert" hidden></p>
    <div class="op-dialog-footer"><button type="button" data-dismiss class="secondary-btn">Cancel</button>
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
  form.onsubmit = event => {
    event.preventDefault()
    for (const input of form.querySelectorAll('input[type="text"], textarea')) input.value = input.value.trim()
    if (!form.reportValidity()) return
    const message = form.querySelector('.op-error')
    try {
      const saved = onSubmit(new FormData(form))
      if (saved === false) {
        form.querySelector('[type="submit"]').disabled = true
        message.textContent = 'Close this form and reopen the latest record before trying again.'
        message.hidden = false
        return
      }
      dialog.close()
    } catch {
      message.textContent = 'Could not save these changes. Please try again.'
      message.hidden = false
    }
  }
  dialog.showModal()
  form.querySelector('input, select, textarea')?.focus()
  return form
}
