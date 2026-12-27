import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import { assinaturaValida, idPagamentoValido, taxaRecebida } from '../api/_lib/webhookPagamento.js'
import { newPhotoPath, photoFileError } from '../src/lib/propertyPhoto.js'

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
const SECRET = 'segredo-so-de-teste'
const BOOKING = { id: '11111111-1111-4111-8111-111111111111', host_id: 'h', status: 'pending', total_amount: 108, first_payment_amount: 108, balance_amount: 0, payment_plan: 'full' }
process.env.VITE_SUPABASE_URL = 'http://banco.test'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'chave-de-teste'
const { default: webhook } = await import('../api/webhook.js')
const { default: notificarLead } = await import('../api/notificar-lead.js')

function sign(id, secret = SECRET, requestId = 'req-1') {
  const ts = '1766800000000'
  return { 'x-request-id': requestId, 'x-signature': `ts=${ts},v1=${crypto.createHmac('sha256', secret).update(`id:${id};request-id:${requestId};ts:${ts};`).digest('hex')}` }
}
const response = () => ({ status(code) { this.code = code; return this }, json(body) { this.body = body; return this } })

// Roda o recebimento de pagamento com banco e Mercado Pago simulados.
async function receive({ id = '123', headers = sign(id), secret = SECRET, payment = {} } = {}) {
  const calls = []
  const realFetch = globalThis.fetch
  if (secret) process.env.MP_WEBHOOK_SECRET = secret; else delete process.env.MP_WEBHOOK_SECRET
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input.url || input)
    calls.push({ url, body: init.body })
    const json = body => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
    if (url.includes('/rest/v1/bookings')) return json(BOOKING)
    if (url.includes('/rest/v1/mp_credentials')) return json({ mp_access_token: 't' })
    if (url.includes('api.mercadopago.com')) return json({ status: 'approved', external_reference: BOOKING.id, transaction_amount: 108, currency_id: 'BRL', date_created: '2026-12-26T10:00:00Z', fee_details: [], ...payment })
    return json(null)
  }
  const res = response()
  try { await webhook({ method: 'POST', headers, query: { 'data.id': id, booking: BOOKING.id, type: 'payment' }, body: { type: 'payment', data: { id } } }, res) }
  finally { globalThis.fetch = realFetch; delete process.env.MP_WEBHOOK_SECRET }
  const rpc = calls.find(call => call.url.includes('/rpc/record_installment_payment'))
  return { code: res.code, calls, sent: rpc && JSON.parse(rpc.body).p_payment }
}

test('pagamento: sem segredo, com assinatura errada ou número estranho, nada é consultado', async () => {
  const silence = console.error; console.error = () => {}
  try {
    for (const [options, code] of [[{ secret: null }, 503], [{ headers: {} }, 401], [{ headers: sign('123', 'outro') }, 401], [{ headers: sign('999') }, 401], [{ id: '123/../9' }, 400]]) {
      const result = await receive(options)
      assert.equal(result.code, code)
      assert.equal(result.calls.length, 0)
    }
  } finally { console.error = silence }
})

test('pagamento: a taxa recebida vai para o banco, e taxa ausente vai como vazia', async () => {
  const paid = await receive({ payment: { fee_details: [{ type: 'application_fee', amount: 8 }, { type: 'mercadopago_fee', amount: 5 }] } })
  assert.equal(paid.code, 200)
  assert.equal(paid.sent.platform_fee, 8)
  assert.equal(paid.sent.provider_fee, 5)
  assert.equal((await receive()).sent.platform_fee, null)
})

test('pagamento: reembolso e contestação continuam registrados com taxa 0', async () => {
  for (const status of ['refunded', 'charged_back']) {
    const result = await receive({ payment: { status, transaction_amount_refunded: 108 } })
    assert.equal(result.code, 200)
    assert.equal(result.sent.status, status)
    assert.equal(result.sent.platform_fee, 0)
  }
  assert.equal(taxaRecebida({ status: 'approved' }), null)
})

test('pagamento: funções de assinatura e número', () => {
  assert.equal(assinaturaValida({ secret: '', headers: sign('1'), paymentId: '1' }), false)
  assert.equal(assinaturaValida({ secret: SECRET, headers: { 'x-signature': 'ts=1,v1=abc' }, paymentId: '1' }), false)
  assert.equal(assinaturaValida({ secret: SECRET, headers: sign('1'), paymentId: '1' }), true)
  assert.equal(idPagamentoValido('123456789'), true)
  for (const id of ['', null, '1a', '1/2', '-1', '1'.repeat(31)]) assert.equal(idPagamentoValido(id), false)
  assert.match(read('api/create-payment.js'), /source_news=webhooks/)
})

test('aviso de lead: exige a senha e nada do formulário vira código no e-mail', async () => {
  const saved = globalThis.fetch
  let email
  const right = 'senha-de-teste-com-mais-de-24'
  Object.assign(process.env, { RESEND_API_KEY: 'x', NOTIFICAR_EMAIL: 'dono@exemplo.test' })
  let checkFails = false
  globalThis.fetch = async (input, init) => {
    if (String(input.url || input).includes('/rpc/conferir_segredo_lead')) return checkFails ? new Response('{"message":"fora"}', { status: 500 }) : new Response(JSON.stringify(JSON.parse(init.body).p_segredo === right), { headers: { 'Content-Type': 'application/json' } })
    email = JSON.parse(init.body); return new Response('{}')
  }
  const silence = console.error; console.error = () => {}
  try {
    const bad = '<img src=x onerror="a">'
    const body = { record: { nome: `Ana\r\n${bad}`, cidade: bad, tipo_espaco: bad, origem: bad, whatsapp: '82999999999' } }
    for (const headers of [{}, { 'x-poolday-secret': 'curta' }, { 'x-poolday-secret': 'errada-mas-com-tamanho-certo' }]) {
      const denied = response(); await notificarLead({ method: 'POST', headers, body }, denied)
      assert.equal(denied.code, 401)
    }
    checkFails = true
    const down = response(); await notificarLead({ method: 'POST', headers: { 'x-poolday-secret': right }, body }, down)
    assert.equal(down.code, 503)
    checkFails = false
    assert.equal(email, undefined)
    const ok = response(); await notificarLead({ method: 'POST', headers: { 'x-poolday-secret': right }, body }, ok)
    assert.equal(ok.code, 200)
    assert.doesNotMatch(email.html, /<img/)
    assert.equal(email.html.split('&lt;img').length - 1, 4)
    assert.doesNotMatch(email.subject, /[\r\n]/)
  } finally { console.error = silence; globalThis.fetch = saved; for (const key of ['RESEND_API_KEY', 'NOTIFICAR_EMAIL']) delete process.env[key] }
})

test('aviso de lead: a senha não fica em arquivo, só no Vault', () => {
  assert.doesNotMatch(read('notificar-lead.sql'), /v_seg|x-poolday-secret/)
  const sql = read('supabase/migrations/20261226143000_aviso_de_lead_no_vault.sql')
  assert.match(sql, /'x-poolday-secret',v_segredo/)
  assert.match(sql, /vault\.create_secret\(replace\(gen_random_uuid/)
  assert.match(sql, /revoke all on function public\.conferir_segredo_lead\(text\) from public, anon, authenticated/)
})

test('pausa da administração: banco protege, anfitrião vê e o Adm libera', () => {
  const sql = read('supabase/migrations/20261226141000_pausa_da_administracao.sql')
  assert.match(sql, /old\.pausado_pela_adm and new\.is_active then raise exception/)
  assert.match(read('src/pages/HostDashboard.jsx'), /Pausado pela equipe PoolDay/)
  assert.match(read('src/components/admin/AdminPanel.jsx'), /Liberar espaço/)
  assert.match(read('api/admin.js'), /is_active,pausado_pela_adm/)
})

test('fotos: o site segue as mesmas regras da pasta no banco', () => {
  const file = (type, size = 10) => ({ type, size, name: 'FOTO.JFIF' })
  assert.equal(photoFileError(file('image/webp')), null)
  assert.match(photoFileError(file('image/svg+xml')), /JPG, PNG ou WebP/)
  assert.match(photoFileError(file('image/png', 10 * 1024 * 1024 + 1)), /10 MB/)
  assert.match(newPhotoPath(BOOKING.id, file('image/jpeg')), /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/)
  assert.match(read('supabase/migrations/20261226142000_pasta_de_fotos.sql'), /file_size_limit=10485760/)
})
