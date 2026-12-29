import { COLUNAS_PUBLICAS, ehEspacoDeTeste, ehUuid, metaDoEspaco } from './espacoPublico.js'
import { paginaHtml } from './paginaHtml.js'
import { textoDoEspaco, TEXTO_SEM_ESPACO } from './textosHtml.js'
import { normalizeSiteUrl, sitemapXml } from './siteUrl.js'

// Página de cada espaço e sitemap, montados na hora pelo middleware. A lista pública do banco (property_listings)
// só tem espaços aprovados e ativos; a chave usada é a pública, a mesma do navegador.
async function buscar(consulta, { url, chave }) {
  const resposta = await fetch(`${url}/rest/v1/property_listings?is_active=is.true&moderation_status=eq.approved&${consulta}`, { headers: { apikey: chave, Accept: 'application/json' }, signal: AbortSignal.timeout(4000) })
  if (!resposta.ok) throw new Error(`property_listings ${resposta.status}`)
  return resposta.json()
}

const SEM_CACHE = 'public, max-age=0, must-revalidate'

export async function respostaEspaco(id, modelo, ambiente) {
  const siteUrl = normalizeSiteUrl(ambiente.siteUrl)
  const responder = (status, corpo) => new Response(corpo, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': SEM_CACHE, ...(status === 503 && { 'Retry-After': '300' }) } })
  let espaco = null
  if (ehUuid(id)) {
    // Banco fora do ar: a página abre para a pessoa, e o Google entende que deve voltar depois.
    try { [espaco = null] = await buscar(`id=eq.${id.toLowerCase()}&select=${COLUNAS_PUBLICAS}&limit=1`, ambiente) }
    catch (erro) { console.error('Página do espaço:', erro.message); return responder(503, modelo) }
  }
  if (!espaco) return responder(404, paginaHtml(modelo, siteUrl, { caminho: '/explorar', titulo: 'Espaço não disponível — PoolDay', descricao: 'Este espaço não está disponível no PoolDay.', texto: TEXTO_SEM_ESPACO, indexar: false }))
  const meta = metaDoEspaco(espaco)
  return responder(200, paginaHtml(modelo, siteUrl, { ...meta, alt: meta.nome, texto: textoDoEspaco(meta) }))
}

export async function respostaSitemap(ambiente) {
  const espacos = []
  for (let inicio = 0; inicio < 40000; inicio += 1000) {
    const parte = await buscar(`select=id,description&order=id&limit=1000&offset=${inicio}`, ambiente)
    espacos.push(...parte)
    if (parte.length < 1000) break
  }
  return new Response(sitemapXml(ambiente.siteUrl, espacos.filter(item => !ehEspacoDeTeste(item)).map(item => `/espaco/${item.id}`)), { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': SEM_CACHE } })
}
