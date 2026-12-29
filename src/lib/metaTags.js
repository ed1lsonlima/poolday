import { SITE_URL } from './site'

// Mantém título, descrição e endereço certos quando a pessoa (ou o Google) navega sem recarregar a página.
export function aplicarMeta({ titulo, descricao, caminho, indexar }) {
  document.title = titulo
  const marcar = (seletor, atributo, valor) => document.head.querySelector(seletor)?.setAttribute(atributo, valor)
  marcar('meta[name="description"]', 'content', descricao)
  marcar('meta[property="og:url"]', 'content', `${SITE_URL}${caminho}`)
  const criar = (seletor, tag, dados) => { if (!document.head.querySelector(seletor)) document.head.append(Object.assign(document.createElement(tag), dados)) }
  if (indexar) {
    document.head.querySelector('meta[name="robots"]')?.remove()
    criar('link[rel="canonical"]', 'link', { rel: 'canonical' })
    marcar('link[rel="canonical"]', 'href', `${SITE_URL}${caminho}`)
  } else {
    document.head.querySelector('link[rel="canonical"]')?.remove()
    criar('meta[name="robots"]', 'meta', { name: 'robots', content: 'noindex, follow' })
  }
}
