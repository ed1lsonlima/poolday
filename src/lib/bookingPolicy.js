const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100
}

export function localDateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Maceio', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const get = type => parts.find(part => part.type === type)?.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function calendarDaysUntil(date, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return Number.NaN
  const [year, month, day] = date.split('-').map(Number)
  const [todayYear, todayMonth, todayDay] = localDateKey(now).split('-').map(Number)
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(todayYear, todayMonth - 1, todayDay)) / DAY_MS)
}

// "Não consegui entrar": reserva confirmada, em qualquer dia dela ou até 12h do dia seguinte ao último.
// O aviso vale por dia: em reserva de vários dias, o cliente pode avisar de novo em outro dia.
export function reportedNoAccessToday(booking, now = new Date()) {
  return Boolean(booking?.no_access_reported_at) && localDateKey(new Date(booking.no_access_reported_at)) === localDateKey(now)
}

export function canReportNoAccess(booking, now = new Date()) {
  if (booking?.status !== 'confirmed' || !(Number(booking.paid_amount) > 0)) return false
  const last = calendarDaysUntil(booking.end_date || booking.date, now)
  if (calendarDaysUntil(booking.date, now) <= 0 && last >= 0) return true
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Maceio', hour: '2-digit', hourCycle: 'h23' }).format(now))
  return last === -1 && hour < 12
}

export function paymentPlanForDate(date, totalAmount, now = new Date()) {
  const days = calendarDaysUntil(date, now)
  const total = roundMoney(totalAmount)
  const depositPlan = false // desde dez/2026 o pagamento é sempre integral na hora de reservar
  const dueNow = depositPlan ? roundMoney(total / 2) : total
  const holdMinutes = days >= 8 ? 24 * 60 : days >= 4 ? 120 : days >= 1 ? 30 : 15
  return {
    days,
    paymentPlan: depositPlan ? 'deposit' : 'full',
    dueNow,
    remaining: roundMoney(total - dueNow),
    holdMinutes,
  }
}

export const NO_CANCEL_REASON = 'Reservas pagas não podem ser canceladas e o valor não é devolvido. Se tiver algum problema, fale com o suporte PoolDay.'

export function calculateCancellation({ totalAmount, paidAmount, createdAt, serviceStartsAt, now = new Date(), cancelledBy = 'client' }) {
  const total = roundMoney(totalAmount)
  const paid = Math.max(0, Math.min(total, roundMoney(paidAmount)))
  const service = new Date(serviceStartsAt)
  const current = new Date(now)
  const hoursUntilService = (service.getTime() - current.getTime()) / HOUR_MS

  if (!Number.isFinite(service.getTime()) || hoursUntilService <= 0) {
    return { canCancel: false, reason: 'A diária já começou. Fale com o suporte PoolDay.', refundAmount: 0, retainedAmount: paid, retentionRate: 1, freeCancellation: false }
  }

  if (paid === 0) {
    return { canCancel: true, refundAmount: 0, retainedAmount: 0, retentionRate: 0, freeCancellation: true, hoursUntilService }
  }

  // Desde dez/2026: reserva paga não tem cancelamento nem reembolso pelo site (nem pelo hóspede, nem pelo anfitrião).
  return { canCancel: false, reason: NO_CANCEL_REASON, refundAmount: 0, retainedAmount: paid, retentionRate: 1, freeCancellation: false, hoursUntilService }
}

