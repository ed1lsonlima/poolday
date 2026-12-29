import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { htmlDasPaginas } from '../vite.config.js'
import { metaDaPagina, PAGINAS } from '../src/lib/paginas.js'
import { metaDoEspaco } from '../src/lib/espacoPublico.js'
import { respostaEspaco, respostaSitemap } from '../src/lib/paginasPublicas.js'
import { robotsTxt, SITE_PATHS, sitemapXml } from '../src/lib/siteUrl.js'
import { ANUNCIE_MACEIO } from '../src/lib/anuncieMaceio.js'
import { escapar } from '../src/lib/paginaHtml.js'
import middleware from '../middleware.js'
import vercel from '../vercel.json' with { type: 'json' }

const SITE = 'https://www.pooldaybr.com'
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')
const index = ler('index.html').replaceAll('__SITE_URL__', SITE)
const paginas = htmlDasPaginas(index, SITE)
const pega = (html, padrao) => html.match(padrao)?.[1]
const canonical = html => pega(html, /<link rel="canonical" href="([^"]*)"/)
const A = '11111111-1111-4111-8111-111111111111', T = '22222222-2222-4222-8222-222222222222', X = '33333333-3333-4333-8333-333333333333'
const foto = 'https://abcdef.supabase.co/storage/v1/object/public/property-images/h/foto.jpg'
const espacoA = { id: A, type: 'chacara', city: 'Maceió', state: 'AL', price_per_day: 400, max_capacity: 30, amenities: ['Piscina', 'Churrasqueira', 'Zap 82999990000'], images: ['https://site-de-fora.com/x.jpg', foto], hora_inicio: 8, hora_fim: 18, description: 'Chame no @perfil, Rua Secreta 10', name: 'Chácara do Fulano' }
const ambiente = { url: 'https://abcdef.supabase.co', chave: 'publica', siteUrl: SITE }

async function comBanco(resposta, fazer) {
  const antes = globalThis.fetch
  globalThis.fetch = async (url, opcoes) => resposta(new URL(url), opcoes)
  try { return await fazer() } finally { globalThis.fetch = antes }
}
const banco = lista => url => Response.json(url.searchParams.has('id') ? lista.filter(item => `eq.${item.id}` === url.searchParams.get('id')) : lista)

test('cada página pública tem título, descrição, endereço e texto próprios', () => {
  const titulos = new Set([pega(index, /<title>([^<]*)/)])
  for (const [caminho, { arquivo, titulo, descricao }] of Object.entries(PAGINAS)) {
    if (!arquivo) continue
    const html = caminho === '/' ? index : paginas.get(arquivo)
    assert.equal(pega(html, /<title>([^<]*)/), titulo, caminho)
    assert.equal(pega(html, /name="description" content="([^"]*)/), descricao, caminho)
    assert.equal(pega(html, /og:title" content="([^"]*)/), titulo, caminho)
    assert.equal(canonical(html), `${SITE}${caminho}`)
    assert.equal(pega(html, /og:url" content="([^"]*)/), `${SITE}${caminho}`)
    assert.doesNotMatch(html, /name="robots"/)
    assert.equal(html.match(/<h1/g).length, 1, caminho)
    if (caminho !== '/') { assert.ok(!titulos.has(titulo), titulo); titulos.add(titulo); assert.ok(vercel.rewrites.some(r => r.source === caminho && r.destination === `/${arquivo}`), caminho) }
  }
})

test('medição e verificação continuam em todas as páginas', () => {
  for (const [arquivo, html] of paginas) { assert.match(html, /AW-354460391/, arquivo); assert.match(html, /DB8OGBRC77UAEK318GUG/, arquivo); assert.match(html, /src\/main\.jsx/, arquivo) }
  assert.ok(existsSync(new URL('../public/googledc7f99787be6cec9.html', import.meta.url)))
  assert.ok(vercel.rewrites.some(r => r.source === '/dono' && r.destination === '/dono.html'))
})

test('página particular ou inexistente não entra nas buscas nem se passa pela inicial', () => {
  for (const arquivo of ['outras.html', 'espaco.html']) { assert.match(paginas.get(arquivo), /name="robots" content="noindex/); assert.equal(canonical(paginas.get(arquivo)), undefined) }
  assert.equal(vercel.rewrites.at(-1).destination, '/outras.html')
  assert.equal(metaDaPagina('/perfil').indexar, false)
  assert.equal(metaDaPagina('/explorar/').caminho, '/explorar')
})

test('Maceió aparece sem prometer ganhos nem dizer que já há espaços', () => {
  const guia = paginas.get('anunciar-piscina-maceio.html')
  for (const { p, r } of ANUNCIE_MACEIO.perguntas) assert.ok(guia.includes(escapar(p)) && guia.includes(escapar(r)))
  for (const html of [index, guia, paginas.get('seja-anfitriao.html')]) { assert.match(html, /Maceió/); assert.doesNotMatch(html, /ganhe até|renda extra|lucr|garantimos/i) }
})

test('espaço aprovado: tipo, capacidade, cidade e foto, sem dado particular', async () => {
  const r = await comBanco(banco([espacoA]), () => respostaEspaco(A.toUpperCase(), paginas.get('espaco.html'), ambiente))
  const html = await r.text()
  assert.equal(r.status, 200)
  assert.equal(pega(html, /<title>([^<]*)/), 'Chácara para até 30 pessoas em Maceió, AL | PoolDay')
  assert.match(html, /name="description" content="[^"]*piscina, churrasqueira\. Preço final de R\$ 432,00 por dia/)
  assert.equal(canonical(html), `${SITE}/espaco/${A}`)
  assert.equal(html.match(/application\/ld\+json/g).length, 1); assert.match(html, /"@type": "WebPage"/)
  assert.equal(pega(html, /og:image" content="([^"]*)/), foto)
  assert.equal(pega(html, /twitter:image" content="([^"]*)/), foto)
  assert.doesNotMatch(html, /name="robots"|Rua Secreta|@perfil|82999990000|Fulano|site-de-fora/)
})

test('espaço pausado, inexistente ou com endereço errado: 404 e fora das buscas', async () => {
  for (const id of [X, 'qualquer-coisa']) {
    const r = await comBanco(banco([espacoA]), () => respostaEspaco(id, paginas.get('espaco.html'), ambiente))
    const html = await r.text()
    assert.equal(r.status, 404); assert.match(html, /noindex/); assert.equal(canonical(html), undefined)
  }
})

test('espaço de teste abre, mas fica fora das buscas e do sitemap', async () => {
  const teste = { ...espacoA, id: T, description: 'Espaço de teste do dono' }
  const html = await (await comBanco(banco([teste]), () => respostaEspaco(T, paginas.get('espaco.html'), ambiente))).text()
  assert.match(html, /noindex/)
  const xml = await (await comBanco(banco([espacoA, teste]), () => respostaSitemap(ambiente))).text()
  assert.ok(xml.includes(`${SITE}/espaco/${A}<`)); assert.ok(!xml.includes(T))
})

test('texto malicioso no cadastro não vira código na página', async () => {
  const html = await (await comBanco(banco([{ ...espacoA, city: '</script><script>alert(1)</script>"$&' }]), () => respostaEspaco(A, paginas.get('espaco.html'), ambiente))).text()
  assert.doesNotMatch(html, /<script>alert/); assert.ok(html.includes('$&amp;'))
})

test('banco fora do ar não tira a página do ar nem apaga a busca', async () => {
  const r = await comBanco(() => new Response('', { status: 500 }), () => respostaEspaco(A, paginas.get('espaco.html'), ambiente))
  assert.equal(r.status, 503); assert.match(await r.text(), /src\/main\.jsx/)
  process.env.VITE_SUPABASE_URL = ambiente.url; process.env.VITE_SUPABASE_ANON_KEY = 'x'
  const mapa = await comBanco(() => { throw new Error('fora do ar') }, () => middleware(new Request(`${SITE}/sitemap.xml`)))
  assert.equal(mapa.headers.get('x-middleware-next'), '1')
})

test('páginas comuns só passam pelo contador de visitas', async () => {
  const r = await comBanco(() => { throw new Error('não deveria buscar') }, () => middleware(new Request(`${SITE}/explorar`, { headers: { 'x-vercel-ip-city': 'Maceio' } })))
  assert.equal(r.headers.get('x-middleware-next'), '1'); assert.match(r.headers.get('set-cookie'), /pd_geo=Maceio/)
})

test('sitemap só tem páginas públicas e robots libera as fotos de /anfitriao', () => {
  assert.ok(SITE_PATHS.includes('/anunciar-piscina-maceio')); assert.ok(!SITE_PATHS.includes('/entrar'))
  assert.equal(sitemapXml(SITE).match(/<loc>/g).length, SITE_PATHS.length)
  assert.match(robotsTxt(), /Allow: \/anfitriao\/\*\.jpg/); assert.match(robotsTxt(), /Disallow: \/anfitriao\n/)
  assert.equal(metaDoEspaco({ ...espacoA, type: 'pool', max_capacity: null, amenities: null, images: null, hora_inicio: null }).titulo, 'Piscina em Maceió, AL | PoolDay')
})
