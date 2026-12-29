// Título e descrição de cada página, num lugar só: valem no HTML que o Google e o WhatsApp leem e na navegação do site.
// arquivo = HTML próprio gerado no build. Página sem arquivo é particular e não entra nas buscas.
const HOME = {
  titulo: 'Aluguel de Piscina e Chácara por Diária | PoolDay Maceió',
  descricao: 'Aluguel de piscina e chácara por diária, começando por Maceió e região, em Alagoas. Fotos, regras e preço final na página de cada espaço, com pagamento seguro.',
}

export const PAGINAS = {
  '/': { ...HOME, arquivo: 'index.html', sitemap: ['daily', '1.0'] },
  '/explorar': { titulo: 'Piscinas e Chácaras para Alugar por Diária | PoolDay', descricao: 'Procure piscina ou chácara para alugar por diária. Escolha a cidade, a data e o número de pessoas e veja o preço final antes de reservar.', arquivo: 'explorar.html', sitemap: ['daily', '0.9'] },
  '/anunciar-piscina-maceio': { titulo: 'Anuncie sua Piscina ou Chácara em Maceió | PoolDay', descricao: 'Tem piscina ou chácara em Maceió ou região? Veja o que preparar, como pensar no preço da diária e como anunciar grátis no PoolDay, sem mensalidade.', arquivo: 'anunciar-piscina-maceio.html', sitemap: ['weekly', '0.8'] },
  '/seja-anfitriao': { titulo: 'Seja Anfitrião: Anuncie seu Espaço em Alagoas | PoolDay', descricao: 'Página própria para a sua piscina ou chácara em Maceió e em toda Alagoas, com fotos, regras e agenda dos dias livres. Menos perguntas repetidas. Grátis para anunciar.', arquivo: 'seja-anfitriao.html', sitemap: ['weekly', '0.8'] },
  '/indique': { titulo: 'Indique um anfitrião: R$ 30 quando o espaço for aprovado — PoolDay', descricao: 'Conhece alguém que aluga piscina ou chácara? Indique e ganhe R$ 30 no Pix quando o espaço dele for cadastrado completo e aprovado no PoolDay.', arquivo: 'indique.html', sitemap: ['monthly', '0.6'] },
  '/indique/regras': { titulo: 'Regulamento: Indique um anfitrião — PoolDay', descricao: 'Regras do programa de indicação de anfitriões do PoolDay.', arquivo: 'indique-regras.html', sitemap: ['yearly', '0.2'] },
  '/cadastro': { titulo: 'Criar conta — PoolDay', descricao: 'Crie sua conta no PoolDay para reservar ou anunciar um espaço.', arquivo: 'cadastro.html', sitemap: ['monthly', '0.5'] },
  '/termos': { titulo: 'Termos de Uso — PoolDay', descricao: 'Termos de uso da plataforma PoolDay.', arquivo: 'termos.html', sitemap: ['yearly', '0.2'] },
  '/privacidade': { titulo: 'Política de Privacidade — PoolDay', descricao: 'Como o PoolDay coleta, utiliza e protege seus dados.', arquivo: 'privacidade.html', sitemap: ['yearly', '0.2'] },
  '/acordo-anfitriao': { titulo: 'Acordo do Anfitrião — PoolDay', descricao: 'Condições para anunciar espaços no PoolDay.', arquivo: 'acordo-anfitriao.html', sitemap: ['yearly', '0.2'] },
  '/cancelamento': { titulo: 'Política de Cancelamento — PoolDay', descricao: 'Regras de pagamento e cancelamento das reservas no PoolDay.', arquivo: 'cancelamento.html', sitemap: ['yearly', '0.2'] },
  '/entrar': { titulo: 'Entrar — PoolDay', descricao: 'Entre na sua conta PoolDay.' },
  '/recuperar-senha': { titulo: 'Recuperar senha — PoolDay', descricao: 'Receba um link seguro para redefinir sua senha.' },
  '/redefinir-senha': { titulo: 'Redefinir senha — PoolDay', descricao: 'Cadastre uma nova senha para sua conta PoolDay.' },
  '/indique/painel': { titulo: 'Minhas indicações — PoolDay', descricao: 'Acompanhe suas indicações de anfitriões no PoolDay.' },
  '/admin': { titulo: 'Administração — PoolDay', descricao: 'Painel privado de administração da plataforma PoolDay.' },
  '/painel': { titulo: 'Painel do dono — PoolDay', descricao: 'Painel privado com os números do PoolDay.' },
}

// Páginas particulares e endereços que não existem. O link compartilhado ainda mostra uma prévia normal.
export const OUTRAS = { titulo: 'PoolDay — Piscinas e espaços de lazer', descricao: HOME.descricao }

export function metaDaPagina(pathname) {
  const caminho = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const pagina = PAGINAS[caminho] || OUTRAS
  return { titulo: pagina.titulo, descricao: pagina.descricao, caminho, indexar: Boolean(pagina.arquivo) }
}
