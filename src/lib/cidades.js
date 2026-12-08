// Busca de cidades do Brasil (lista do IBGE guardada no próprio site).
// Entende maiúscula/minúscula, acento, espaço a mais e pequenos erros de digitação.

export const UF_NOMES = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal',
  ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
  PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
}

const CAPITAIS = new Set(['Rio Branco/AC', 'Maceió/AL', 'Macapá/AP', 'Manaus/AM', 'Salvador/BA', 'Fortaleza/CE', 'Brasília/DF',
  'Vitória/ES', 'Goiânia/GO', 'São Luís/MA', 'Cuiabá/MT', 'Campo Grande/MS', 'Belo Horizonte/MG', 'Belém/PA', 'João Pessoa/PB',
  'Curitiba/PR', 'Recife/PE', 'Teresina/PI', 'Rio de Janeiro/RJ', 'Natal/RN', 'Porto Alegre/RS', 'Porto Velho/RO', 'Boa Vista/RR',
  'Florianópolis/SC', 'São Paulo/SP', 'Aracaju/SE', 'Palmas/TO'])

// O PoolDay começa por Alagoas: em empate, cidades daqui aparecem primeiro.
const UF_PREFERIDA = 'AL'

export function normalizar(texto) {
  return String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim()
}

const NOME_PARA_UF = Object.fromEntries([
  ...Object.entries(UF_NOMES).map(([uf, nome]) => [normalizar(nome), uf]),
  ...Object.keys(UF_NOMES).map(uf => [uf.toLowerCase(), uf]),
])

export function rotuloCidade(cidade) {
  if (!cidade) return ''
  return `${cidade.nome}, ${UF_NOMES[cidade.uf] || cidade.uf}, Brasil`
}

export function prepararCidades(linhas) {
  return linhas.map(([id, nome, uf]) => ({ id: String(id), nome, uf, chave: normalizar(nome), capital: CAPITAIS.has(`${nome}/${uf}`) }))
}

let carregando = null
export function carregarCidades() {
  if (!carregando) carregando = import('../data/cidades-br.json').then(m => prepararCidades(m.default || m))
  return carregando
}

// Distância de edição (com troca de letras vizinhas), parando cedo quando passa do limite.
function distancia(a, b, limite) {
  if (Math.abs(a.length - b.length) > limite) return limite + 1
  let antes = null
  let linhaAnterior = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const linha = [i]
    let menor = i
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(linhaAnterior[j] + 1, linha[j - 1] + 1, linhaAnterior[j - 1] + custo)
      if (antes && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, antes[j - 2] + 1)
      linha.push(v)
      if (v < menor) menor = v
    }
    if (menor > limite) return limite + 1
    antes = linhaAnterior
    linhaAnterior = linha
  }
  return linhaAnterior[b.length]
}

const tolerancia = n => (n <= 3 ? 0 : n <= 5 ? 1 : n <= 9 ? 2 : 3)

// Separa "maceio, al" / "maceio alagoas" em cidade + estado.
function separarEstado(texto) {
  const partes = String(texto || '').split(/[,\-/]/)
  if (partes.length > 1) {
    const uf = NOME_PARA_UF[normalizar(partes.slice(1).join(' ').replace(/\bbrasil\b/i, ''))]
    return { cidade: normalizar(partes[0]), uf: uf || null }
  }
  const n = normalizar(texto)
  const palavras = n.split(' ')
  for (let k = Math.min(3, palavras.length - 1); k >= 1; k--) {
    const uf = NOME_PARA_UF[palavras.slice(-k).join(' ')]
    if (uf) return { cidade: palavras.slice(0, -k).join(' '), uf }
  }
  return { cidade: n, uf: null }
}

function pontuar(c, q, uf) {
  let p = 0
  if (c.chave === q) p = 1000
  else if (c.chave.startsWith(q)) p = 800 - Math.min(c.chave.length - q.length, 40)
  else if (c.chave.split(' ').some(palavra => palavra.startsWith(q))) p = 600
  else if (q.length >= 4 && c.chave.includes(q)) p = 500
  else {
    const lim = tolerancia(q.length)
    if (!lim) return 0
    const d = Math.min(distancia(q, c.chave.slice(0, q.length), lim), distancia(q, c.chave, lim))
    if (d > lim) return 0
    p = 400 - d * 60
  }
  if (uf) p += c.uf === uf ? 300 : -200
  if (c.uf === UF_PREFERIDA) p += 60
  if (c.capital) p += 40
  return p
}

export function buscarCidades(cidades, texto, limite = 5) {
  const { cidade: q, uf } = separarEstado(texto)
  if (!q) return []
  const achadas = []
  for (const c of cidades) {
    const p = pontuar(c, q, uf)
    if (p > 0) achadas.push([p, c])
  }
  achadas.sort((a, b) => b[0] - a[0] || a[1].nome.localeCompare(b[1].nome, 'pt'))
  return achadas.slice(0, limite).map(([, c]) => c)
}

// A cidade que a pessoa quis dizer, quando há confiança suficiente.
export function melhorCidade(cidades, texto) {
  const { cidade: q, uf } = separarEstado(texto)
  if (q.length < 3) return null
  let melhor = null
  let melhorPonto = 0
  for (const c of cidades) {
    const p = pontuar(c, q, uf)
    if (p > melhorPonto) { melhor = c; melhorPonto = p }
  }
  return melhorPonto >= 300 ? melhor : null
}
