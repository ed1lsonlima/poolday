import crypto from 'crypto'

export const idPagamentoValido = id => /^[0-9]{1,30}$/.test(String(id ?? ''))

// Assinatura x-signature do Mercado Pago. Sem segredo configurado, nada é aceito.
export function assinaturaValida({ secret, headers = {}, paymentId }) {
  if (!secret) return false
  const parts = Object.fromEntries(String(headers['x-signature'] || '').split(',').map(part => part.trim().split('=')))
  if (!parts.ts || !/^[0-9a-f]{64}$/i.test(parts.v1 || '')) return false
  const requestId = headers['x-request-id']
  const manifest = `id:${String(paymentId).toLowerCase()};${requestId ? `request-id:${requestId};` : ''}ts:${parts.ts};`
  const expected = crypto.createHmac('sha256', secret).update(manifest).digest()
  return crypto.timingSafeEqual(expected, Buffer.from(parts.v1, 'hex'))
}

// Taxa do PoolDay informada pelo Mercado Pago. Sem ela, devolve null, e o banco não confirma a reserva.
export function taxaRecebida(payment) {
  if (['refunded', 'charged_back'].includes(payment.status)) return 0
  const fees = (payment.fee_details || []).filter(fee => fee.type === 'application_fee')
  return fees.length ? Math.round(fees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0) * 100) / 100 : null
}
