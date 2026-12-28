import test from 'node:test'
import assert from 'node:assert/strict'
import { monthCells, toKey, validOccupiedDates } from '../src/lib/calendar.js'
import { createProperty, saveOccupiedDates } from '../src/lib/submitProperty.js'
import { propertyFormError } from '../src/lib/propertyValidation.js'
import { loadPropertyDraft, savePropertyDraft } from '../src/lib/propertyDraft.js'

const NOW = new Date(2026, 11, 28, 22, 30) // segunda, 28/12/2026
const ALL = [0, 1, 2, 3, 4, 5, 6]

// Banco simulado, com as mesmas travas do real: id único, dono e data sem repetir.
function fakeDb({ failDates = 0, loseAnswer = false } = {}) {
  const properties = new Map(), dates = new Map()
  const conflict = { code: '23505', message: 'duplicate key' }
  const query = run => { const filters = {}; const q = { eq(k, v) { filters[k] = v; return q }, in(k, v) { filters[k] = v; return q }, select() { return q }, then(ok, no) { return Promise.resolve(run(filters)).then(ok, no) } }; return q }
  return { properties, dates, from: table => table === 'properties' ? {
    insert: async row => { if (properties.has(row.id)) return { error: conflict }; properties.set(row.id, row); if (loseAnswer) { loseAnswer = false; return { error: { message: 'Failed to fetch' } } } return { error: null } },
    update: changes => query(f => { const row = properties.get(f.id); if (!row || row.host_id !== f.host_id) return { data: [], error: null }; Object.assign(row, changes); return { data: [{ id: f.id }], error: null } }),
  } : {
    upsert: async rows => { if (failDates-- > 0) return { error: { message: 'Failed to fetch' } }; rows.forEach(row => dates.set(`${row.property_id}|${row.date}`, row)); return { error: null } },
    select: () => query(f => ({ data: [...dates.values()].filter(row => row.property_id === f.property_id), error: null })),
    delete: () => query(f => { f.date.forEach(date => dates.delete(`${f.property_id}|${date}`)); return { error: null } }),
  } }
}
const payload = { host_id: 'dono', price_per_day: 100, is_active: false, visit_consent_at: 'agora' }

test('datas: tira passado, repetidas, inválidas e dias da semana fechados', () => {
  const dates = ['2026-12-27', '2026-12-28', '2026-12-28', '2027-02-31', 'x', null, '2027-01-02', '2027-01-03']
  assert.deepEqual(validOccupiedDates(dates, ALL, NOW), ['2026-12-28', '2027-01-02', '2027-01-03'])
  assert.deepEqual(validOccupiedDates(dates, [6], NOW), ['2027-01-02'])
  assert.deepEqual(validOccupiedDates(undefined, ALL, NOW), [])
})

test('calendário: mês completo e dia local, sem trocar por causa do fuso', () => {
  assert.equal(toKey(NOW), '2026-12-28')
  const cells = monthCells(new Date(2027, 1, 1))
  assert.equal(cells.filter(Boolean).length, 28)
  assert.equal(cells.length % 7, 0)
  assert.equal(cells.findIndex(Boolean), 1)
})

test('cadastro novo pede a resposta; a edição não', () => {
  const data = { form: { city: 'Maceió', state: 'AL', price_per_day: 100, max_capacity: 10, hora_inicio: 8, hora_fim: 22, address: 'Rua 1' }, images: ['a'], amenities: [], availableDays: ALL }
  assert.equal(propertyFormError(data), null)
  assert.equal(propertyFormError({ ...data, occupied: { none: false, dates: [] } }).step, 1)
  assert.equal(propertyFormError({ ...data, occupied: { none: true, dates: [] } }), null)
  assert.equal(propertyFormError({ ...data, occupied: { none: false, dates: ['2027-01-02'] } }), null)
})

test('envio: grava o espaço e as datas uma vez só', async () => {
  const db = fakeDb()
  await createProperty(db, 'p1', payload)
  await saveOccupiedDates(db, 'p1', ['2027-01-02', '2027-01-03'])
  assert.equal(db.properties.size, 1)
  assert.deepEqual([...db.dates.values()].map(row => row.date), ['2027-01-02', '2027-01-03'])
})

test('envio: resposta perdida e nova tentativa não duplicam o espaço', async () => {
  const db = fakeDb({ loseAnswer: true })
  await assert.rejects(createProperty(db, 'p1', payload))
  await createProperty(db, 'p1', { ...payload, price_per_day: 150 })
  assert.equal(db.properties.size, 1)
  assert.equal(db.properties.get('p1').price_per_day, 150)
  await assert.rejects(createProperty(db, 'p1', { ...payload, host_id: 'outro' }))
})

test('envio: falha nas datas aparece, e a nova tentativa deixa só as escolhidas', async () => {
  const db = fakeDb({ failDates: 1 })
  await createProperty(db, 'p1', payload)
  await assert.rejects(saveOccupiedDates(db, 'p1', ['2027-01-02']))
  await saveOccupiedDates(db, 'p1', ['2027-01-02', '2027-01-03'])
  await saveOccupiedDates(db, 'p1', ['2027-01-03'])
  assert.deepEqual([...db.dates.values()].map(row => row.date), ['2027-01-03'])
  await saveOccupiedDates(db, 'p1', [])
  assert.equal(db.dates.size, 0)
})

test('rascunho guarda as datas e a identidade do espaço', () => {
  const data = new Map()
  const storage = { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, value) }
  savePropertyDraft(storage, 'a', { form: {}, occupiedDates: ['2027-01-02'], noOccupied: false, propertyId: 'p1', created: true })
  const saved = loadPropertyDraft(storage, 'a')
  assert.deepEqual([saved.occupiedDates, saved.propertyId, saved.created], [['2027-01-02'], 'p1', true])
})
