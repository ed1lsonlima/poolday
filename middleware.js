import { respostaEspaco, respostaSitemap } from './src/lib/paginasPublicas.js'

// Roda antes das páginas (arquivos e /api ficam de fora) e do sitemap. Faz duas coisas:
// 1. Guarda a cidade aproximada que a Vercel já informa em cada acesso, para a contagem de visitas.
// 2. Monta o HTML próprio de cada espaço e o sitemap com os espaços ativos.
// Qualquer falha aqui segue para os arquivos prontos do site: a página nunca deixa de abrir.
export const config = { matcher: ['/((?!api/|assets/|.*\\.[a-z0-9]+$).*)', '/sitemap.xml'] }

const ambiente = () => ({ url: process.env.VITE_SUPABASE_URL, chave: process.env.VITE_SUPABASE_ANON_KEY, siteUrl: process.env.SITE_URL || process.env.VITE_SITE_URL })

async function paginaPropria(request) {
  if (!['GET', 'HEAD'].includes(request.method)) return null
  const { pathname } = new URL(request.url)
  const espaco = /^\/espaco\/([^/]+)\/?$/.exec(pathname)?.[1]
  if (!espaco && pathname !== '/sitemap.xml') return null
  const env = ambiente()
  if (!env.url || !env.chave) return null
  if (!espaco) return respostaSitemap(env)
  // O modelo vem da mesma publicação. O cookie só serve para abrir as prévias protegidas da Vercel.
  const cookie = request.headers.get('cookie')
  const modelo = await fetch(new URL('/espaco.html', request.url), { headers: cookie ? { cookie } : {}, signal: AbortSignal.timeout(4000) })
  const html = modelo.ok ? await modelo.text() : ''
  return html.includes('<!--seo-->') ? respostaEspaco(espaco, html, env) : null
}

export default async function middleware(request) {
  let response = null
  try { response = await paginaPropria(request) } catch (error) { console.error('Página própria:', error.message) }
  response ||= new Response(null, { headers: { 'x-middleware-next': '1' } })
  const parts = ['x-vercel-ip-city', 'x-vercel-ip-country-region', 'x-vercel-ip-country'].map(name => request.headers.get(name) || '')
  if (parts.some(Boolean) && !new URL(request.url).pathname.endsWith('.xml')) response.headers.set('set-cookie', `pd_geo=${encodeURIComponent(parts.join('|'))}; Path=/; Max-Age=86400; SameSite=Lax; Secure`)
  return response
}
