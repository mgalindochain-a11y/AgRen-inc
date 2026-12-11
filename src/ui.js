import { createElement, Bird, Layers, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, BriefcaseBusiness, ChartColumnIncreasing, ChartNoAxesCombined, ClipboardList, Egg, FileText, LayoutDashboard, Plus, SlidersHorizontal, Sprout, UsersRound } from 'lucide'

const artwork = { bird: Bird, units: Layers, arrowDown: ArrowDownRight, arrowRight: ArrowRight, arrowUp: ArrowUpRight, briefcase: BriefcaseBusiness, chart: ChartColumnIncreasing, forecast: ChartNoAxesCombined, operations: ClipboardList, ledger: BookOpen, egg: Egg, file: FileText, overview: LayoutDashboard, plus: Plus, setup: SlidersHorizontal, sprout: Sprout, users: UsersRound }

export function icon(name, size = 18) {
  return createElement(artwork[name], { width: size, height: size, 'stroke-width': 1.65, 'aria-hidden': 'true', focusable: 'false' }).outerHTML
}

export const number = value => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(value)
export const money = value => '$' + new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(value)
export function shifted(iso, days) {
  const date = new Date(iso + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
export function dateLabel(iso, options = { month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat('es-MX', { ...options, timeZone: 'UTC' }).format(new Date(iso + 'T12:00:00Z'))
}
