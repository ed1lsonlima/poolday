// Monta o HTML de cada página a partir do index.html já pronto: quem lê o site sem JavaScript
// (Google, Bing, ChatGPT, WhatsApp) recebe título, descrição, endereço, imagem e texto próprios.
export const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const ESTILO = 'font-family:system-ui,sans-serif;max-width:640px;margin:0 auto;padding:48px 20px;text-align:center;color:#1f2937'
export const NOINDEX = '<meta name="robots" content="noindex, follow" />'

export function paginaHtml(html, siteUrl, { caminho, titulo, descricao, texto, imagem, alt, indexar = true }) {
  const endereco = `${siteUrl}${caminho}`
  const trocar = (padrao, valor) => { html = html.replace(padrao, (_, antes, depois) => `${antes}${escapar(valor)}${depois}`) }
  trocar(/(<title>)[^<]*(<\/title>)/, titulo)
  for (const nome of ['og:title', 'twitter:title']) trocar(new RegExp(`(<meta (?:property|name)="${nome}" content=")[^"]*(")`), titulo)
  for (const nome of ['description', 'og:description', 'twitter:description']) trocar(new RegExp(`(<meta (?:property|name)="${nome}" content=")[^"]*(")`), descricao)
  trocar(/(<meta property="og:url" content=")[^"]*(")/, endereco)
  trocar(/(<link rel="canonical" href=")[^"]*(")/, endereco)
  if (imagem) {
    trocar(/(<meta property="og:image" content=")[^"]*(")/, imagem)
    trocar(/(<meta name="twitter:image" content=")[^"]*(")/, imagem)
    trocar(/(<meta property="og:image:alt" content=")[^"]*(")/, alt || titulo)
    // O tamanho e o formato da foto do anfitrião não são conhecidos.
    html = html.replace(/\s*<meta property="og:image:(?:type|width|height)"[^>]*>/g, '')
  }
  // Modelos fora das buscas vêm sem canonical e sem dados estruturados: coloca de volta quando a página entra.
  html = html.replace(/\s*<meta name="robots"[^>]*>/g, '')
  if (indexar && !html.includes('<link rel="canonical"')) html = html.replace('</title>', () => `</title>\n    <link rel="canonical" href="${escapar(endereco)}" />`)
  if (indexar && !html.includes('application/ld+json')) html = html.replace('</head>', () => '  <script type="application/ld+json"></script>\n  </head>')
  if (!indexar) {
    html = html.replace(/\s*<link rel="canonical"[^>]*>/, '').replace(/(<title>[^<]*<\/title>)/, (_, tag) => `${tag}\n    ${NOINDEX}`)
  }
  // "<" escapado: um texto do banco não consegue fechar a tag do script.
  const dados = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', name: titulo, description: descricao, url: endereco, inLanguage: 'pt-BR', ...(imagem && { image: imagem }) }, null, 2).replace(/</g, '\\u003c')
  return html
    .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => indexar ? `\n    <script type="application/ld+json">\n${dados}\n    </script>` : '')
    .replace(/<!--seo-->[\s\S]*?<!--\/seo-->/, () => `<!--seo--><main style="${ESTILO}">${texto}</main><!--/seo-->`)
}
