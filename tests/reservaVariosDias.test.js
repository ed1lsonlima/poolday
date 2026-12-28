import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { bookingLabelBR, bookingOptions, bookingStayText, holdsDates, longestWeekRun, nextPeriod, periodDates, periodDays, periodError, periodLabel, stayText } from '../src/lib/bookingPeriod.js'
import { canReportNoAccess, reportedNoAccessToday } from '../src/lib/bookingPolicy.js'
import { guestTotal } from '../src/lib/hostPricing.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const empty = { start: '', end: '' }

test('conta os dias, inclusive na virada do ano', () => {
  assert.equal(periodDays('2027-01-10', ''), 1)
  assert.equal(periodDays('2026-12-30', '2027-01-02'), 4)
  assert.deepEqual(periodDates('2026-12-31', '2027-01-01'), ['2026-12-31', '2027-01-01'])
  assert.equal(periodDays('2027-01-10', '2027-01-09'), 0)
  assert.equal(periodLabel('2027-01-10'), '10/01/2027')
  assert.equal(periodLabel('2027-01-10', '2027-01-12'), '10/01 a 12/01/2027 (3 dias)')
  assert.equal(periodLabel('2026-12-31', '2027-01-01'), '31/12/2026 a 01/01/2027 (2 dias)')
  assert.equal(bookingLabelBR({ date: '2027-01-10' }), '10/01/2027')
})

test('um toque escolhe um dia e o segundo fecha o período', () => {
  const options = { maxDays: 3 }
  const first = nextPeriod(empty, '2027-01-10', options)
  assert.deepEqual(first, { start: '2027-01-10', end: '', error: null })
  assert.deepEqual(nextPeriod(first, '2027-01-12', options), { start: '2027-01-10', end: '2027-01-12', error: null })
  assert.equal(nextPeriod(first, '2027-01-08', options).start, '2027-01-08')
  assert.deepEqual(nextPeriod({ start: '2027-01-10', end: '2027-01-12' }, '2027-01-11', options), { start: '2027-01-11', end: '', error: null })
  assert.deepEqual(nextPeriod(first, '2027-01-11', { maxDays: 1 }), { start: '2027-01-11', end: '', error: null })
})

test('recusa limite, dia ocupado no meio e dia da semana fechado', () => {
  assert.match(periodError('2027-01-10', '2027-01-13', { maxDays: 3 }), /até 3 dias/)
  assert.match(periodError('2027-01-10', '2027-01-12', { maxDays: 3, unavailable: new Set(['2027-01-11']) }), /11\/01/)
  assert.match(periodError('2027-01-09', '2027-01-11', { maxDays: 3, availableWeekdays: [0, 6] }), /11\/01/)
  assert.equal(periodError('2027-01-09', '2027-01-10', { maxDays: 3, availableWeekdays: ['0', '6'] }), null)
  assert.match(nextPeriod({ start: '2027-01-10', end: '' }, '2027-01-12', { maxDays: 3, unavailable: new Set(['2027-01-11']) }).error, /11\/01/)
})

test('textos usam o horário real e dizem se pode dormir', () => {
  assert.equal(stayText({ start: 7, end: 19, days: 2, overnight: false }), 'Das 7h às 19h, todos os dias. O grupo sai à noite e volta no dia seguinte.')
  assert.match(stayText({ start: 7, end: 19, days: 2, overnight: true }), /^Entrada às 7h do primeiro dia e saída às 19h do último\./)
  assert.equal(stayText({ start: 9, end: 18, days: 1, overnight: true }), 'Das 9h às 18h.')
  const booking = { date: '2027-01-10', end_date: '2027-01-11', overnight: false, service_starts_at: '2027-01-10T10:00:00Z', service_ends_at: '2027-01-11T22:00:00Z' }
  assert.match(bookingStayText(booking), /^Das 7h às 19h, todos os dias/)
})

test('opções do anfitrião: um dia nunca permite dormir', () => {
  assert.deepEqual(bookingOptions({}), { max_booking_days: 1, allows_overnight: false })
  assert.deepEqual(bookingOptions({ max_booking_days: 1, allows_overnight: true }), { max_booking_days: 1, allows_overnight: false })
  assert.deepEqual(bookingOptions({ max_booking_days: '3', allows_overnight: true }), { max_booking_days: 3, allows_overnight: true })
  assert.equal(longestWeekRun([0, 5, 6]), 3)
  assert.equal(longestWeekRun([6]), 1)
  assert.equal(longestWeekRun([0, 1, 2, 3, 4, 5, 6]), Infinity)
})

test('reserva vencida sem pagamento não prende os dias', () => {
  const now = new Date('2027-01-01T12:00:00Z')
  const hold = { status: 'pending', payment_state: 'awaiting_first_payment' }
  assert.equal(holdsDates({ ...hold, hold_expires_at: '2027-01-01T11:59:00Z' }, now), false)
  assert.equal(holdsDates({ ...hold, hold_expires_at: '2027-01-01T12:10:00Z' }, now), true)
  assert.equal(holdsDates({ status: 'confirmed' }, now), true)
  assert.equal(holdsDates({ status: 'cancelled' }, now), false)
})

test('não consegui entrar vale até 12h do dia seguinte ao último', () => {
  const booking = { status: 'confirmed', paid_amount: 1080, date: '2027-01-10', end_date: '2027-01-12' }
  assert.equal(canReportNoAccess(booking, new Date('2027-01-09T20:00:00-03:00')), false)
  assert.equal(canReportNoAccess(booking, new Date('2027-01-11T20:00:00-03:00')), true)
  assert.equal(canReportNoAccess(booking, new Date('2027-01-13T11:59:00-03:00')), true)
  assert.equal(canReportNoAccess(booking, new Date('2027-01-13T12:00:00-03:00')), false)
})

test('preço da tela segue a conta do banco', () => {
  assert.equal(guestTotal(500 * 3), 1620)
  assert.equal(guestTotal(333.33 * 3), 1079.99)
})

test('banco confere dias, permissões e preço, e o servidor só repassa', () => {
  const sql = read('supabase/migrations/20261228120000_reserva_varios_dias.sql')
  assert.match(sql, /primary key \(property_id, date\)/)
  for (const code of ['LIMITE_DE_DIAS', 'CONDICOES_ALTERADAS', 'PRECO_ALTERADO', 'DATA_INDISPONIVEL', 'DIA_RESERVADO']) assert.ok(sql.includes(code), code)
  for (const name of ['create_booking_hold_v3', 'quote_booking_v3']) assert.match(sql, new RegExp(`revoke all on function public\\.${name}\\([^)]*\\) from public, anon, authenticated`))
  assert.match(read('api/create-booking.js'), /create_booking_hold_v3/)
  assert.match(read('api/booking-quote.js'), /quote_booking_v3/)
})

test('aviso de acesso vale por dia', () => {
  const now = new Date('2027-01-11T09:00:00-03:00')
  assert.equal(reportedNoAccessToday({ no_access_reported_at: '2027-01-11T08:00:00-03:00' }, now), true)
  assert.equal(reportedNoAccessToday({ no_access_reported_at: '2027-01-10T22:00:00-03:00' }, now), false)
  assert.equal(reportedNoAccessToday({}, now), false)
})
