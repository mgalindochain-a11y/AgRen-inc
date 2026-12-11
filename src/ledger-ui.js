import { escape } from './record-form.js'

export function button(label, action, primary = false) {
  return `<button type="button" class="${primary ? 'primary-btn' : 'secondary-btn'}" data-action="${escape(action)}">${escape(label)}</button>`
}

export function sectionHead(title, actionsHtml = '') {
  return `<header class="lg-section-head"><h2>${escape(title)}</h2><div class="lg-tools">${actionsHtml}</div></header>`
}

export function stats(items) {
  return `<dl class="lg-stats">${items.map(([label, value, detail]) =>
    `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd>${detail ? `<small>${escape(detail)}</small>` : ''}</div>`
  ).join('')}</dl>`
}

export function panel(title, bodyHtml, actionsHtml = '') {
  return `<section class="panel lg-panel"><header><h3>${escape(title)}</h3><div class="lg-tools">${actionsHtml}</div></header>${bodyHtml}</section>`
}

export function table(headers, rows, emptyText = 'Aún no hay registros.') {
  if (!rows.length) return `<p class="lg-empty">${escape(emptyText)}</p>`
  return `<div class="lg-table-wrap"><table class="lg-table"><thead><tr>${headers.map(label => `<th scope="col">${escape(label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map(value => `<td>${escape(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}
