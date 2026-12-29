import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MODELOS, dataHora, linkListaEspera, mensagemPara, primeiroNome, telefoneBR } from '../src/lib/listaEspera.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const texto = link => new URL(link).searchParams.get('text')

test('o link abre a conversa certa, com ou sem 55 na lista', () => {
  for (const whatsapp of ['82900000001', '5582900000001', '(82) 90000-0001']) {
    const link = linkListaEspera({ whatsapp, nome: 'maria da silva', texto: MODELOS[0].texto })
    assert.equal(new URL(link).pathname, '/5582900000001')
    assert.match(texto(link), /^Oi, Maria! Tudo bem\?/)
  }
  assert.equal(new URL(linkListaEspera({ whatsapp: '55900000001', nome: 'Ana', texto: 'Oi' })).pathname, '/5555900000001')
  assert.equal(linkListaEspera({ whatsapp: '123', nome: 'Ana', texto: 'Oi' }), null)
  assert.equal(linkListaEspera({ whatsapp: '82900000001', nome: 'Ana', texto: '   ' }), null)
})

test('nome entra sozinho e caracteres especiais não quebram o link', () => {
  assert.equal(primeiroNome('  JOÃO  Pedro'), 'João')
  assert.equal(primeiroNome('érica'), 'Érica')
  assert.equal(mensagemPara('Oi, {nome}! Tchau, {nome}.', 'Ana B'), 'Oi, Ana! Tchau, Ana.')
  assert.equal(mensagemPara('Oi, {nome}!', ''), 'Oi!')
  assert.equal(texto(linkListaEspera({ whatsapp: '82900000001', nome: '$& Zé', texto: 'Oi, {nome}! 50% & mais? #já' })), 'Oi, $&! 50% & mais? #já')
})

test('os dois modelos são os aprovados', () => {
  assert.deepEqual(MODELOS.map(item => item.id), ['procura', 'abertura'])
  assert.match(MODELOS[0].texto, /qual cidade, data, quantas pessoas e até que valor\?$/)
  assert.match(MODELOS[1].texto, /https:\/\/www\.pooldaybr\.com\/explorar\./)
  assert.equal(telefoneBR('5582900000001'), '(82) 90000-0001')
  assert.equal(telefoneBR('8230000001'), '(82) 3000-0001')
  assert.equal(dataHora('2026-12-29T17:30:00Z'), '29/12/2026 às 14:30')
})

test('marca só pelo servidor, com auditoria e sem nome nem telefone', () => {
  const sql = read('supabase/migrations/20261229120000_lista_espera_avisados.sql')
  assert.match(sql, /revoke all on function public\.admin_marcar_lista_espera\([^)]*\) from public, anon, authenticated/)
  assert.match(sql, /admin_members/)
  assert.doesNotMatch(sql.slice(sql.indexOf('insert into public.admin_audit')), /\.nome|\.whatsapp/)
  assert.match(read('api/admin.js'), /admin_marcar_lista_espera/)
})
