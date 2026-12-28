import { formatDateBR } from './formatDate.js'

// Regras de tela da reserva de um ou mais dias. Quem decide de verdade é o banco (create_booking_hold_v3).
export const MAX_DAYS_OPTIONS = [2, 3, 4, 5, 6, 7, 10, 15, 30]

const dayNumber = key => {
  const [year, month, day] = String(key).slice(0, 10).split('-').map(Number)
  return Date.UTC(year, month - 1, day) / 86400000
}

export const lastDay = booking => booking?.end_date || booking?.date || ''
export const periodDays = (start, end) => start ? dayNumber(end || start) - dayNumber(start) + 1 : 0
export const periodDates = (start, end) => Array.from({ length: Math.max(0, periodDays(start, end)) },
  (_, index) => new Date((dayNumber(start) + index) * 86400000).toISOString().slice(0, 10))

// "10/01/2027" ou "10/01 a 12/01/2027 (3 dias)"
export function periodLabel(start, end) {
  const days = periodDays(start, end)
  if (days <= 1) return formatDateBR(start)
  const first = formatDateBR(start)
  return `${start.slice(0, 4) === end.slice(0, 4) ? first.slice(0, 5) : first} a ${formatDateBR(end)} (${days} dias)`
}
export const bookingLabelBR = booking => periodLabel(booking?.date, lastDay(booking))

// Reserva que ainda prende os dias: paga ou com o prazo de pagamento correndo.
export const holdsDates = (booking, now = new Date()) => booking.status === 'confirmed'
  || (booking.status === 'pending' && (booking.payment_state !== 'awaiting_first_payment' || Date.parse(booking.hold_expires_at) > now.getTime()))

const hour = value => `${Number(value)}h`
export function stayText({ start, end, days, overnight }) {
  if (start == null || end == null) return ''
  if (days <= 1) return `Das ${hour(start)} às ${hour(end)}.`
  return overnight
    ? `Entrada às ${hour(start)} do primeiro dia e saída às ${hour(end)} do último. Pode dormir no espaço.`
    : `Das ${hour(start)} às ${hour(end)}, todos os dias. O grupo sai à noite e volta no dia seguinte.`
}

// Horário copiado na reserva: não muda se o anfitrião alterar o espaço depois.
export function bookingStayText(booking) {
  const local = value => value ? Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Maceio', hour: '2-digit', hourCycle: 'h23' }).format(new Date(value))) : null
  return stayText({ start: local(booking?.service_starts_at), end: local(booking?.service_ends_at), days: periodDays(booking?.date, lastDay(booking)), overnight: booking?.overnight })
}

export function periodError(start, end, { maxDays = 1, availableWeekdays, unavailable } = {}) {
  const dates = periodDates(start, end)
  if (!dates.length) return 'Escolha a data.'
  if (dates.length > maxDays) return maxDays === 1 ? 'Este espaço aceita reserva de 1 dia.' : `Este espaço aceita até ${maxDays} dias seguidos.`
  const closed = dates.find(key => unavailable?.has(key) || (availableWeekdays?.length && !availableWeekdays.map(Number).includes(new Date(`${key}T12:00:00Z`).getUTCDay())))
  return closed ? `O dia ${formatDateBR(closed).slice(0, 5)} não está livre. Escolha dias seguidos que estejam livres.` : null
}

// Toque no calendário: o primeiro marca o início; o segundo, depois dele, marca o fim.
export function nextPeriod(current, day, options) {
  if (!current.start || current.end || day <= current.start || (options?.maxDays ?? 1) <= 1) return { start: day, end: '', error: null }
  const error = periodError(current.start, day, options)
  return error ? { start: day, end: '', error } : { start: current.start, end: day, error: null }
}

// Opções do anfitrião, prontas para gravar.
export function bookingOptions(form) {
  const days = Number(form.max_booking_days) || 1
  return { max_booking_days: days, allows_overnight: days > 1 && form.allows_overnight === true }
}

// Quantos dias seguidos cabem nos dias da semana que o anfitrião abre.
export function longestWeekRun(availableDays) {
  const open = new Set((availableDays || []).map(Number))
  if (open.size === 7) return Infinity
  let best = 0, run = 0
  for (let index = 0; index < 14; index++) { run = open.has(index % 7) ? run + 1 : 0; best = Math.max(best, run) }
  return best
}
