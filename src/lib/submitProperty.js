// Envio do espaço e dos dias ocupados. O id nasce no aparelho e fica no rascunho:
// se a internet cair e o anfitrião tentar de novo, o mesmo espaço é usado, sem criar outro.
// Devolve true quando o espaço já existia de uma tentativa anterior.
export async function createProperty(db, id, payload) {
  const { error } = await db.from('properties').insert({ id, ...payload })
  if (!error) return false
  if (error.code !== '23505') throw error
  // Já tinha sido criado na tentativa anterior: atualiza com o que está na tela.
  const { host_id: hostId, is_active: _active, visit_consent_at: _consent, ...changes } = payload
  const { data, error: updateError } = await db.from('properties').update(changes).eq('id', id).eq('host_id', hostId).select('id')
  if (updateError) throw updateError
  if (!data?.length) throw new Error('ESPACO_NAO_ENCONTRADO')
  return true
}

// Deixa no calendário exatamente as datas escolhidas. Pode ser repetido sem duplicar.
export async function saveOccupiedDates(db, propertyId, dates) {
  if (dates.length) {
    const { error } = await db.from('blocked_dates').upsert(dates.map(date => ({ property_id: propertyId, date })), { onConflict: 'property_id,date', ignoreDuplicates: true })
    if (error) throw error
  }
  const { data, error } = await db.from('blocked_dates').select('date').eq('property_id', propertyId)
  if (error) throw error
  const saved = new Set((data || []).map(item => item.date))
  if (dates.some(date => !saved.has(date))) throw new Error('DATAS_NAO_SALVAS')
  const extra = [...saved].filter(date => !dates.includes(date))
  if (extra.length) {
    const { error: deleteError } = await db.from('blocked_dates').delete().eq('property_id', propertyId).in('date', extra)
    if (deleteError) throw deleteError
  }
}
