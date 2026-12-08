import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { prepararCidades, buscarCidades, melhorCidade, rotuloCidade, normalizar } from '../src/lib/cidades.js'

const cidades = prepararCidades(JSON.parse(readFileSync(new URL('../src/data/cidades-br.json', import.meta.url), 'utf8')))
const primeira = texto => buscarCidades(cidades, texto)[0]
const quis = texto => melhorCidade(cidades, texto)

test('a lista tem todas as cidades do Brasil e as 102 de Alagoas', () => {
  assert.equal(cidades.length, 5571)
  assert.equal(cidades.filter(c => c.uf === 'AL').length, 102)
})

test('completa enquanto digita: "MAC" já sugere Maceió primeiro', () => {
  assert.equal(primeira('MAC').nome, 'Maceió')
  assert.equal(primeira('mac').nome, 'Maceió')
  assert.ok(buscarCidades(cidades, 'mac').length > 1)
})

test('ignora acento, maiúscula e espaço a mais', () => {
  for (const t of ['maceio', 'MACEIÓ', '  Maceió ', 'MaCeIo']) assert.equal(quis(t).nome, 'Maceió', t)
  assert.equal(quis('palmeira dos indios').nome, 'Palmeira dos Índios')
  assert.equal(quis('sao paulo').nome, 'São Paulo')
})

test('entende erro de digitação', () => {
  for (const t of ['maseio', 'maceoi', 'macieo', 'maceiu']) assert.equal(quis(t)?.nome, 'Maceió', t)
  assert.equal(quis('palmera dos indios')?.nome, 'Palmeira dos Índios')
  assert.equal(quis('arapiracca')?.nome, 'Arapiraca')
  assert.equal(quis('marechal deodoro')?.uf, 'AL')
})

test('entende o estado junto: "Maceió, Alagoas" e "rio largo al"', () => {
  assert.equal(quis('Maceió, Alagoas, Brasil').id, '2704302')
  assert.equal(quis('rio largo al').nome, 'Rio Largo')
  assert.equal(quis('bom jesus, pi').uf, 'PI')
})

test('busca por palavra do meio e mostra cidade, estado e país', () => {
  assert.equal(primeira('indios').nome, 'Palmeira dos Índios')
  assert.equal(rotuloCidade(quis('maceio')), 'Maceió, Alagoas, Brasil')
})

test('texto curto ou sem sentido não chuta cidade', () => {
  assert.equal(quis('ma'), null)
  assert.equal(quis('xqzwk'), null)
  assert.deepEqual(buscarCidades(cidades, ''), [])
  assert.equal(normalizar('Água  Branca!'), 'agua branca')
})
