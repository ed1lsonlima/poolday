import test from 'node:test'
import assert from 'node:assert/strict'
import { approvalEmail, approvalWhatsappLink, whatsappNumber } from '../src/lib/avisoAprovacao.js'
import { enviarEmailAprovacao } from '../api/_lib/avisoAprovacao.js'

test('WhatsApp: aceita formatos comuns e recusa número incompleto', () => {
  assert.equal(whatsappNumber('(82) 99999-9999'), '5582999999999')
  assert.equal(whatsappNumber('+55 82 99999-9999'), '5582999999999')
  assert.equal(whatsappNumber('55999999999'), '5555999999999')
  assert.equal(whatsappNumber('9999'), null)
  assert.equal(approvalWhatsappLink({ phone: '', propertyId: 'x' }), null)
  assert.match(decodeURIComponent(approvalWhatsappLink({ phone: '82999999999', hostName: 'Maria Silva', propertyId: 'abc' })), /Oi, Maria!.*\/espaco\/abc/)
})

test('e-mail de aprovação não deixa o nome virar código', () => {
  assert.doesNotMatch(approvalEmail({ hostName: '<img>', propertyName: '<script>', propertyId: 'x' }).html, /<img>|<script>/)
})

test('sem domínio liberado, o e-mail não sai e a aprovação continua', async () => {
  const saved = { key: process.env.RESEND_API_KEY, from: process.env.RESEND_FROM }
  const db = { from() { throw new Error('não deveria consultar') } }
  try {
    process.env.RESEND_API_KEY = 'teste'; delete process.env.RESEND_FROM
    assert.equal(await enviarEmailAprovacao(db, 'x'), false)
    process.env.RESEND_FROM = 'PoolDay <onboarding@resend.dev>'
    assert.equal(await enviarEmailAprovacao(db, 'x'), false)
  } finally {
    for (const [name, value] of [['RESEND_API_KEY', saved.key], ['RESEND_FROM', saved.from]]) { if (value === undefined) delete process.env[name]; else process.env[name] = value }
  }
})
