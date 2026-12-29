import { ANUNCIE_MACEIO } from './anuncieMaceio.js'
import { PAGINAS } from './paginas.js'
import { escapar } from './paginaHtml.js'

const links = lista => `<p>${lista.map(([para, texto]) => `<a href="${para}">${escapar(texto)}</a>`).join(' · ')}</p>`
const VER = ['/explorar', 'Ver piscinas e chácaras']
const ANUNCIAR = ['/anunciar-piscina-maceio', 'Anunciar em Maceió']
const CADASTRAR = ['/cadastro?role=host', 'Cadastrar meu espaço grátis']
const simples = (caminho, titulo) => `<h1>${escapar(titulo)}</h1><p>${escapar(PAGINAS[caminho].descricao)}</p>${links([['/', 'Página inicial'], VER])}`

const maceio = () => {
  const { titulo, intro, blocos, perguntas } = ANUNCIE_MACEIO
  return `<h1>${escapar(titulo)}</h1>${intro.map(p => `<p>${escapar(p)}</p>`).join('')}${blocos.map(b => `<h2>${escapar(b.titulo)}</h2>${b.texto ? `<p>${escapar(b.texto)}</p>` : ''}<ul style="text-align:left">${b.itens.map(i => `<li>${escapar(i)}</li>`).join('')}</ul>`).join('')}<h2>Perguntas de quem vai anunciar</h2>${perguntas.map(({ p, r }) => `<h3>${escapar(p)}</h3><p>${escapar(r)}</p>`).join('')}${links([CADASTRAR, ['/seja-anfitriao', 'Como é a página do espaço']])}`
}

export const TEXTOS = {
  '/explorar': () => `<h1>Piscinas e chácaras para alugar por diária</h1><p>Escolha a cidade, a data e o número de pessoas. Cada espaço tem fotos, comodidades, regras, limite de pessoas e o preço final, com a taxa de serviço incluída.</p><p>O PoolDay está começando por Maceió e região, em Alagoas.</p>${links([['/', 'Como funciona'], ANUNCIAR])}`,
  '/anunciar-piscina-maceio': maceio,
  '/seja-anfitriao': () => `<h1>Anuncie sua piscina ou chácara para aluguel por diária</h1>
      <p>Seu espaço em Maceió ou em qualquer cidade de Alagoas com página própria: fotos, comodidades, regras, preço e os dias livres num link só. O cliente vê tudo sozinho, e você para de responder as mesmas perguntas no Instagram.</p>
      <p>Agenda sempre em dia, reservas e conversas num lugar só. Grátis para anunciar e sem mensalidade; 0% de taxa para o anfitrião nas 3 primeiras reservas; depois, 7% da diária, que você pode repassar no preço.</p>
      ${links([CADASTRAR, ['/anunciar-piscina-maceio', 'Guia para anunciar em Maceió']])}`,
  '/indique': () => `<h1>Indique e ganhe R$ 30 no Pix</h1><p>${escapar(PAGINAS['/indique'].descricao)}</p>${links([['/indique/regras', 'Regulamento']])}`,
  '/indique/regras': () => simples('/indique/regras', 'Regulamento: Indique um anfitrião'),
  '/cadastro': () => simples('/cadastro', 'Criar conta no PoolDay'),
  '/termos': () => simples('/termos', 'Termos de Uso'),
  '/privacidade': () => simples('/privacidade', 'Política de Privacidade'),
  '/acordo-anfitriao': () => simples('/acordo-anfitriao', 'Acordo do Anfitrião'),
  '/cancelamento': () => simples('/cancelamento', 'Política de Cancelamento'),
}

export const TEXTO_OUTRAS = `<h1>PoolDay</h1><p>Aluguel de piscina e chácara por diária.</p>${links([['/', 'Página inicial'], VER])}`

export const textoDoEspaco = meta => `<h1>${escapar(meta.nome)}</h1><p>${escapar(meta.descricao)}</p>${meta.horario ? `<p>Diária ${escapar(meta.horario)}.</p>` : ''}${meta.comodidades.length ? `<h2>O que tem no espaço</h2><ul style="text-align:left">${meta.comodidades.map(item => `<li>${escapar(item)}</li>`).join('')}</ul>` : ''}<p>O endereço completo aparece depois do pagamento.</p>${links([VER, ['/', 'Como funciona']])}`
export const TEXTO_SEM_ESPACO = `<h1>Este espaço não está disponível</h1><p>O anúncio pode ter sido pausado ou o endereço está errado.</p>${links([VER, ['/', 'Página inicial']])}`
