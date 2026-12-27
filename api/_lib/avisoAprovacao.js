import { approvalEmail } from '../../src/lib/avisoAprovacao.js'

// Só envia quando o domínio do PoolDay estiver liberado no Resend e RESEND_FROM configurado na Vercel.
// Falha no e-mail nunca desfaz nem trava a aprovação.
export async function enviarEmailAprovacao(db, propertyId) {
  const { RESEND_API_KEY: key, RESEND_FROM: from } = process.env
  if (!key || !from || from.includes('@resend.dev')) return false
  try {
    const { data: property } = await db.from('properties').select('id,name,host_id').eq('id', propertyId).single()
    const { data: host } = await db.from('profiles').select('name,email').eq('id', property.host_id).single()
    if (!host?.email) return false
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(5000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [host.email], ...approvalEmail({ hostName: host.name, propertyName: property.name, propertyId: property.id }) }),
    })
    if (!response.ok) console.error('E-mail de aprovação recusado:', response.status)
    return response.ok
  } catch (error) { console.error('E-mail de aprovação:', error.name); return false }
}
