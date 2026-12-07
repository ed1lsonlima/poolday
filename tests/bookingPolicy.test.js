import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateCancellation, paymentPlanForDate } from '../src/lib/bookingPolicy.js'

const NOW = new Date('2026-09-20T12:00:00-03:00')

test('cobra sempre o valor integral, mesmo com muita antecedência', () => {
  assert.deepEqual(paymentPlanForDate('2026-09-28', 601, NOW), {
    days: 8, paymentPlan: 'full', dueNow: 601, remaining: 0, holdMinutes: 1440,
  })
})

test('reduz o bloqueio temporário perto da diária', () => {
  assert.equal(paymentPlanForDate('2026-09-26', 600, NOW).paymentPlan, 'full')
  assert.equal(paymentPlanForDate('2026-09-26', 600, NOW).holdMinutes, 120)
  assert.equal(paymentPlanForDate('2026-09-22', 600, NOW).holdMinutes, 30)
})

test('reserva paga não pode ser cancelada pelo hóspede nem devolve dinheiro', () => {
  const result = calculateCancellation({ totalAmount: 600, paidAmount: 600, createdAt: '2026-09-19T10:00:00-03:00', serviceStartsAt: '2026-10-25T08:00:00-03:00', now: NOW })
  assert.equal(result.canCancel, false)
  assert.equal(result.refundAmount, 0)
  assert.match(result.reason, /suporte PoolDay/)
})

test('reserva paga também não pode ser cancelada pelo anfitrião pelo site', () => {
  const result = calculateCancellation({ totalAmount: 600, paidAmount: 600, createdAt: '2026-09-01T10:00:00-03:00', serviceStartsAt: '2026-09-25T08:00:00-03:00', now: NOW, cancelledBy: 'host' })
  assert.equal(result.canCancel, false)
  assert.equal(result.refundAmount, 0)
})

test('data presa ainda sem pagamento pode ser liberada', () => {
  const result = calculateCancellation({ totalAmount: 600, paidAmount: 0, createdAt: '2026-09-20T10:00:00-03:00', serviceStartsAt: '2026-09-25T08:00:00-03:00', now: NOW })
  assert.equal(result.canCancel, true)
  assert.equal(result.refundAmount, 0)
})
