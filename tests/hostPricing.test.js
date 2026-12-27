import test from 'node:test'
import assert from 'node:assert/strict'
import { guestFee, guestTotal, hostPayout, listedPriceForPayout, suggestedDailyPrice } from '../src/lib/hostPricing.js'

test('R$500 anunciados geram R$425 após a promoção', () => {
  assert.equal(hostPayout(500), 465)
})

test('sugestão permite receber o valor desejado após a taxa', () => {
  assert.equal(listedPriceForPayout(500), 537.63)
  assert.equal(hostPayout(537.63), 500)
  for (const wanted of [30, 50, 100, 199.99, 850]) {
    const suggested = listedPriceForPayout(wanted)
    assert.ok(hostPayout(suggested) >= wanted)
    assert.ok(hostPayout(suggested - 0.01) < wanted)
  }
})


test('o cliente paga a diária mais 8%, e o PoolDay fica com 15% no total', () => {
  assert.equal(guestFee(500), 40)
  assert.equal(guestTotal(500), 540)
  assert.equal(Math.round((guestTotal(500) - hostPayout(500)) * 100) / 100, 75)
  assert.equal(guestTotal(99.99), 107.99)
  for (const invalido of [0, -1, '', 'x', undefined]) assert.equal(guestTotal(invalido), 0)
})

test('preço sugerido é redondo e nunca faz o anfitrião receber menos', () => {
  assert.equal(suggestedDailyPrice(500), 538)
  for (let wanted = 30; wanted <= 3000; wanted += 0.5) {
    const suggested = suggestedDailyPrice(wanted)
    assert.ok(Number.isInteger(suggested))
    assert.ok(hostPayout(suggested) >= wanted)
    assert.ok(hostPayout(suggested - 1) < wanted)
  }
})
