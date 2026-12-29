import { guestTotal } from './hostPricing.js'

// Como um espaço aparece no Google e no WhatsApp. Só entram tipo, capacidade, cidade, preço, horário e comodidades
// da lista do site: nada de endereço, bairro, texto livre, contato ou nome do anfitrião.
export const COLUNAS_PUBLICAS = 'id,type,city,state,price_per_day,max_capacity,amenities,images,hora_inicio,hora_fim,description'
const TIPOS = { pool: 'Piscina', chacara: 'Chácara', gourmet: 'Espaço gourmet', court: 'Quadra', soccer: 'Campo de futebol', futevolei: 'Quadra de futevôlei' }
const COMODIDADES = ['Piscina', 'Banheiro', 'Área coberta', 'Wi-Fi', 'Estacionamento', 'Spa', 'Vista mar', 'Jardim', 'Deck', 'Churrasqueira', 'Área gourmet']

export const ehUuid = id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || '')

// Espaço de teste do dono: com "espaço de teste" na descrição, abre normalmente, mas fica fora das buscas.
export const ehEspacoDeTeste = espaco => /espa[cç]o de teste/i.test(String(espaco?.description || '').normalize('NFC'))

export function metaDoEspaco(espaco) {
  const tipo = TIPOS[espaco.type] || 'Espaço de lazer'
  const cidade = [espaco.city, espaco.state].map(item => String(item || '').trim()).filter(Boolean).join(', ')
  const pessoas = Number(espaco.max_capacity) > 0 ? ` para até ${Number(espaco.max_capacity)} pessoas` : ''
  const nome = `${tipo}${pessoas}${cidade ? ` em ${cidade}` : ''}`
  const comodidades = COMODIDADES.filter(item => (espaco.amenities || []).includes(item) && !(espaco.type === 'pool' && item === 'Piscina'))
  const total = guestTotal(espaco.price_per_day)
  const preco = total ? total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ') : ''
  const horario = Number.isInteger(espaco.hora_inicio) && Number.isInteger(espaco.hora_fim) ? `das ${espaco.hora_inicio}h às ${espaco.hora_fim}h` : ''
  const lista = comodidades.slice(0, 4).map(item => item === 'Wi-Fi' ? item : item.toLocaleLowerCase('pt-BR')).join(', ')
  return {
    nome, comodidades, preco, horario,
    titulo: `${nome} | PoolDay`,
    descricao: `${tipo} para alugar por diária${cidade ? ` em ${cidade}` : ''}${pessoas && `,${pessoas}`}${lista ? `, com ${lista}` : ''}.${preco ? ` Preço final de ${preco} por dia.` : ''} Veja fotos, regras e dias livres no PoolDay.`,
    caminho: `/espaco/${String(espaco.id).toLowerCase()}`,
    imagem: (espaco.images || []).find(url => /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/property-images\/[^\s"'<>]+$/.test(url)) || null,
    indexar: !ehEspacoDeTeste(espaco),
  }
}
