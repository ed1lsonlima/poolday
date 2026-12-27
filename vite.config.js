import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { normalizeSiteUrl, robotsTxt, sitemapXml } from './src/lib/siteUrl.js'

// Um único endereço público (VITE_SITE_URL, padrão https://www.pooldaybr.com)
// para canonical, og, sitemap e robots.
function siteUrlPlugin(siteUrl) {
  return {
    name: 'poolday-site-url',
    transformIndexHtml: html => html.replaceAll('__SITE_URL__', siteUrl),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemapXml(siteUrl) })
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robotsTxt(siteUrl) })
    },
    // /indique e /seja-anfitriao ganham título, prévia e texto próprios: o WhatsApp não executa o
    // JavaScript do site, e o Google lê primeiro o HTML.
    writeBundle(options) {
      const index = join(options.dir, 'index.html')
      if (!existsSync(index)) return
      const html = readFileSync(index, 'utf8')
      writeFileSync(join(options.dir, 'indique.html'), indiqueHtml(html, siteUrl))
      writeFileSync(join(options.dir, 'seja-anfitriao.html'), anfitriaoHtml(html, siteUrl))
    },
  }
}

const INDIQUE_TITULO = 'Indique um anfitrião: R$ 30 quando o espaço for aprovado — PoolDay'
const INDIQUE_DESCRICAO = 'Conhece alguém que aluga piscina ou chácara? Indique e ganhe R$ 30 no Pix quando o espaço dele for cadastrado completo e aprovado no PoolDay.'

const ANFITRIAO_TITULO = 'Anuncie sua Piscina ou Chácara por Diária | PoolDay'
const ANFITRIAO_DESCRICAO = 'Página própria para a sua piscina ou chácara, com fotos, comodidades, regras e agenda dos dias livres. Pare de responder as mesmas perguntas no Instagram. Grátis para anunciar.'
const ESTILO = 'font-family:system-ui,sans-serif;max-width:640px;margin:0 auto;padding:48px 20px;text-align:center;color:#1f2937'
const ANFITRIAO_TEXTO = `<main style="${ESTILO}">
      <h1>Anuncie sua piscina ou chácara para aluguel por diária</h1>
      <p>Seu espaço com página própria: fotos, comodidades, regras, preço e os dias livres num link só. O cliente vê tudo sozinho, e você para de responder as mesmas perguntas no Instagram.</p>
      <p>Agenda sempre em dia, reservas e conversas num lugar só. Grátis para anunciar e sem mensalidade; 0% de taxa para o anfitrião nas 3 primeiras reservas; depois, 7% da diária, que você pode repassar no preço.</p>
      <p><a href="/cadastro?role=host">Cadastrar meu espaço grátis</a></p>
    </main>`
const INDIQUE_TEXTO = `<main style="${ESTILO}">
      <h1>Indique e ganhe R$ 30 no Pix</h1>
      <p>${INDIQUE_DESCRICAO}</p>
    </main>`

// Copia o index.html trocando título, descrição, endereço, texto e dados estruturados da página.
function paginaHtml(html, siteUrl, { caminho, titulo, descricao, texto }) {
  const dados = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', name: titulo, description: descricao, url: `${siteUrl}${caminho}`, inLanguage: 'pt-BR' }, null, 2)
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${titulo}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${descricao}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${titulo}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${descricao}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${titulo}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${descricao}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${siteUrl}${caminho}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${siteUrl}${caminho}$2`)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => `<script type="application/ld+json">\n${dados}\n    </script>`)
    .replace(/<!--seo-->[\s\S]*?<!--\/seo-->/, () => `<!--seo-->${texto}<!--/seo-->`)
}

export const indiqueHtml = (html, siteUrl) => paginaHtml(html, siteUrl, { caminho: '/indique', titulo: INDIQUE_TITULO, descricao: INDIQUE_DESCRICAO, texto: INDIQUE_TEXTO })
export const anfitriaoHtml = (html, siteUrl) => paginaHtml(html, siteUrl, { caminho: '/seja-anfitriao', titulo: ANFITRIAO_TITULO, descricao: ANFITRIAO_DESCRICAO, texto: ANFITRIAO_TEXTO })

// No ambiente local, /dono e /dono/... abrem a área do dono (em produção quem faz isso é o vercel.json).
function areaDoDonoLocal() {
  return {
    name: 'poolday-area-do-dono-local',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const caminho = (req.url || '').split('?')[0]
        if (caminho === '/dono' || caminho.startsWith('/dono/')) req.url = '/dono.html'
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const siteUrl = normalizeSiteUrl(env.VITE_SITE_URL)
  return {
    plugins: [react(), siteUrlPlugin(siteUrl), areaDoDonoLocal()],
    define: { 'import.meta.env.VITE_SITE_URL': JSON.stringify(siteUrl) },
    // Duas páginas: o site (index.html) e a área do dono (dono.html), com login separado.
    build: { rollupOptions: { input: { main: 'index.html', dono: 'dono.html' } } },
  }
})
