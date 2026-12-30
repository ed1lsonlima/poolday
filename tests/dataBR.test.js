import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { diasDoMes, mascaraData, mudarMes, nomeMes, paraBR, paraISO } from '../src/lib/dataBR.js'

test('data em português vai e volta sem trocar dia e mês', () => {
  assert.equal(paraBR('2026-12-05'), '05/12/2026')
  assert.equal(paraISO('05/12/2026'), '2026-12-05')
  assert.equal(paraISO('29/02/2028'), '2028-02-29')
  for (const ruim of ['', '31/02/2026', '29/02/2026', '12/31/2026', '05/12/26', '05/12/0026', '5/1/2026']) assert.equal(paraISO(ruim), '', ruim)
})

test('barras entram sozinhas ao digitar, apagar e colar', () => {
  assert.deepEqual(['0', '05', '051', '0512', '05122', '05122026', '051220269'].map(mascaraData), ['0', '05', '05/1', '05/12', '05/12/2', '05/12/2026', '05/12/2026'])
  assert.equal(mascaraData('05/1'), '05/1')
  assert.equal(mascaraData('5/3/2026'), '05/03/2026')
  assert.equal(mascaraData('2026-12-05'), '05/12/2026')
})

test('calendário começa no domingo e vira o ano', () => {
  const dias = diasDoMes('2026-12')
  assert.equal(dias.indexOf('2026-12-01'), 2) // terça-feira
  assert.equal(dias.at(-1), '2026-12-31')
  assert.equal(mudarMes('2026-12', 1), '2027-01')
  assert.equal(mudarMes('2026-01', -1), '2025-12')
  assert.equal(nomeMes('2026-12'), 'dezembro de 2026')
})

test('nenhuma tela usa o campo de data do navegador', () => {
  const raiz = new URL('../src/', import.meta.url)
  for (const arquivo of readdirSync(raiz, { recursive: true }).filter(nome => nome.endsWith('.jsx'))) assert.doesNotMatch(readFileSync(new URL(arquivo.replaceAll('\\', '/'), raiz), 'utf8'), /type=["'{]+(date|datetime-local|month)["'}]/, arquivo)
})
