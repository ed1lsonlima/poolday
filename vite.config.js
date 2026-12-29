import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { OUTRAS, PAGINAS } from './src/lib/paginas.js'
import { paginaHtml } from './src/lib/paginaHtml.js'
import { TEXTO_OUTRAS, TEXTOS } from './src/lib/textosHtml.js'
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
    // Cada página pública ganha título, prévia e texto próprios: o WhatsApp não executa o JavaScript
    // do site, e o Google lê primeiro o HTML.
    writeBundle(options) {
      const index = join(options.dir, 'index.html')
      if (!existsSync(index)) return
      const html = readFileSync(index, 'utf8')
      for (const [arquivo, pagina] of htmlDasPaginas(html, siteUrl)) writeFileSync(join(options.dir, arquivo), pagina)
    },
  }
}

// Um HTML por página pública, mais dois modelos fora das buscas: espaco.html (que o middleware completa
// com o espaço) e outras.html (páginas particulares e endereços que não existem).
export function htmlDasPaginas(html, siteUrl) {
  const paginas = Object.entries(PAGINAS).filter(([caminho, pagina]) => pagina.arquivo && caminho !== '/')
    .map(([caminho, { arquivo, titulo, descricao }]) => [arquivo, paginaHtml(html, siteUrl, { caminho, titulo, descricao, texto: TEXTOS[caminho]() })])
  const modelo = paginaHtml(html, siteUrl, { caminho: '/', ...OUTRAS, texto: TEXTO_OUTRAS, indexar: false })
  return new Map([...paginas, ['espaco.html', modelo], ['outras.html', modelo]])
}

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
