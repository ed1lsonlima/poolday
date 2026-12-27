// Taxa do PoolDay (dez/2026): 15% no total, divididos entre os dois lados.
// - Cliente: 8% somados à diária anunciada, em toda reserva.
// - Anfitrião: 7% descontados da diária, a partir da 4ª reserva (as 3 primeiras têm 0%).
// Quem cobra de verdade é o banco (create_booking_hold_v2 e quote_booking_v2). Mude os dois juntos.
export const HOST_FEE_RATE = 0.07
export const GUEST_FEE_RATE = 0.08

const toCents = value => Math.round(Number(value) * 100)

export function guestFee(listedPrice) {
  const cents = toCents(listedPrice)
  if (!Number.isFinite(cents) || cents <= 0) return 0
  return Math.round(cents * GUEST_FEE_RATE) / 100
}

// O que o cliente paga: diária anunciada + taxa de serviço.
export function guestTotal(listedPrice) {
  const cents = toCents(listedPrice)
  if (!Number.isFinite(cents) || cents <= 0) return 0
  return (cents + Math.round(cents * GUEST_FEE_RATE)) / 100
}

export function hostPayout(listedPrice) {
  const cents = toCents(listedPrice)
  if (!Number.isFinite(cents) || cents <= 0) return 0
  const feeCents = Math.round(cents * HOST_FEE_RATE)
  return (cents - feeCents) / 100
}

export function listedPriceForPayout(desiredPayout) {
  const targetCents = toCents(desiredPayout)
  if (!Number.isFinite(targetCents) || targetCents <= 0) return 0
  let listedCents = Math.ceil(targetCents / (1 - HOST_FEE_RATE))
  while (listedCents - Math.round(listedCents * HOST_FEE_RATE) < targetCents) listedCents++
  while (listedCents > 1 && listedCents - 1 - Math.round((listedCents - 1) * HOST_FEE_RATE) >= targetCents) listedCents--
  return listedCents / 100
}

// Sugestão mostrada ao anfitrião: arredonda para cima, em reais inteiros, para nunca receber menos que o desejado.
export const suggestedDailyPrice = desiredPayout => Math.ceil(listedPriceForPayout(desiredPayout))
