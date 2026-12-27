import test from 'node:test'
import assert from 'node:assert/strict'
import { EXEMPLOS_AVISOS, EXEMPLOS_DESCRICAO, EXEMPLOS_REGRAS, alternarExemplo, temExemplo } from '../src/lib/exemplosAnuncio.js'
import { containsExternalContact } from '../src/lib/propertySafety.js'

test('exemplos: adiciona, tira e preserva o que a pessoa escreveu', () => {
  const [som] = EXEMPLOS_REGRAS
  const com = alternarExemplo('Minha regra.', som, EXEMPLOS_REGRAS)
  assert.equal(com, `Minha regra.\n${som.texto}`)
  assert.ok(temExemplo(com, som))
  assert.equal(alternarExemplo(com, som, EXEMPLOS_REGRAS), 'Minha regra.')
  assert.equal(alternarExemplo(undefined, som, EXEMPLOS_REGRAS), som.texto)
})

test('exemplos: frases contrárias não ficam juntas', () => {
  const [nao, sim] = EXEMPLOS_REGRAS.filter(item => item.grupo === 'animais')
  assert.equal(alternarExemplo(nao.texto, sim, EXEMPLOS_REGRAS), sim.texto)
})

test('exemplos: nenhuma frase pronta é barrada como contato externo', () => {
  for (const item of [...EXEMPLOS_DESCRICAO, ...EXEMPLOS_REGRAS, ...EXEMPLOS_AVISOS]) assert.equal(containsExternalContact(item.texto), false, item.texto)
})
