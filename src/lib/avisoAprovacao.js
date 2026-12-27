// Aviso de espaço aprovado: mensagem do WhatsApp (o dono envia com um toque) e e-mail automático.
export const PAINEL_URL = 'https://www.pooldaybr.com/anfitriao'

const firstName = name => String(name || '').trim().split(/\s+/)[0] || ''
const greeting = name => (firstName(name) ? `Oi, ${firstName(name)}!` : 'Oi!')

export function whatsappNumber(phone) {
  let digits = String(phone || '').replace(/\D/g, '').replace(/^0+/, '')
  if (digits.startsWith('55') && digits.length >= 12) digits = digits.slice(2)
  return digits.length === 10 || digits.length === 11 ? `55${digits}` : null
}

export function approvalWhatsappLink({ phone, hostName, propertyId }) {
  const number = whatsappNumber(phone)
  if (!number) return null
  const text = `${greeting(hostName)} Aqui é do PoolDay. Seu espaço foi aprovado e já está no site: https://www.pooldaybr.com/espaco/${propertyId}\n\nPara cuidar da agenda e das reservas, entre no seu painel: ${PAINEL_URL}`
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

export function approvalEmail({ hostName, propertyName, propertyId }) {
  const link = `https://www.pooldaybr.com/espaco/${encodeURIComponent(propertyId)}`
  return {
    subject: 'Seu espaço foi aprovado no PoolDay',
    text: `${greeting(hostName)}\n\nSeu espaço "${propertyName}" foi aprovado e já está no site.\n\nVer o anúncio: ${link}\nAbrir o painel: ${PAINEL_URL}\n\nEquipe PoolDay`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#1f2937"><h1 style="font-size:21px;color:#1a6dbf">Seu espaço foi aprovado</h1><p>${escapeHtml(greeting(hostName))}</p><p>O anúncio <b>${escapeHtml(propertyName)}</b> foi aprovado e já está no site.</p><p><a href="${link}" style="display:inline-block;background:#1a6dbf;color:#fff;text-decoration:none;font-weight:700;padding:13px 20px;border-radius:12px">Ver meu anúncio</a></p><p><a href="${PAINEL_URL}">Abrir meu painel</a></p><p>Equipe PoolDay</p></div>`,
  }
}
