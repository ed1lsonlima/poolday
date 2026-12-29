// Datas do Adm: na tela, sempre dd/mm/aaaa; por dentro, aaaa-mm-dd. Contas em UTC para o fuso não mudar o dia.
export const paraBR = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.split('-').reverse().join('/') : ''

export function paraISO(texto) {
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto || '')
  if (!partes) return ''
  const iso = `${partes[3]}-${partes[2]}-${partes[1]}`
  const data = new Date(`${iso}T00:00:00Z`)
  return Number(partes[3]) >= 2000 && !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === iso ? iso : ''
}

// Coloca as barras enquanto a pessoa digita. Aceita também uma data colada como 2026-12-05.
export function mascaraData(texto) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(texto).trim())) return paraBR(texto.trim())
  const pedacos = String(texto).split('/')
  // "5/3/2026" vira "05/03/2026".
  const completo = pedacos.length > 1 ? pedacos.map((p, i) => i < 2 && i < pedacos.length - 1 && /^\d$/.test(p) ? `0${p}` : p).join('') : String(texto)
  const n = completo.replace(/\D/g, '').slice(0, 8)
  return [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('/')
}

export function mudarMes(mes, quanto) {
  const [ano, numero] = mes.split('-').map(Number)
  return new Date(Date.UTC(ano, numero - 1 + quanto, 1)).toISOString().slice(0, 7)
}

// Dias do mês, com espaços vazios antes do dia 1 (a semana começa no domingo).
export function diasDoMes(mes) {
  const [ano, numero] = mes.split('-').map(Number)
  const vazios = new Date(Date.UTC(ano, numero - 1, 1)).getUTCDay()
  const total = new Date(Date.UTC(ano, numero, 0)).getUTCDate()
  return [...Array(vazios).fill(null), ...Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`)]
}
export const nomeMes = mes => new Date(`${mes}-01T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
