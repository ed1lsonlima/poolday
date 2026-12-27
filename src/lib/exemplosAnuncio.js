// Frases prontas do cadastro do espaço. O anfitrião toca para adicionar e pode editar depois.
// "grupo" marca frases que se contradizem: ao escolher uma, a outra sai.
export const EXEMPLOS_DESCRICAO = [
  { rotulo: 'Festas em família', texto: 'Ideal para aniversários e confraternizações em família.' },
  { rotulo: 'Bom para crianças', texto: 'Espaço tranquilo, bom para quem vem com crianças.' },
  { rotulo: 'Dia de churrasco', texto: 'Ótimo para passar o dia na piscina e fazer um churrasco.' },
  { rotulo: 'Bastante verde', texto: 'Lugar com bastante verde, sombra e ar livre.' },
  { rotulo: 'Fácil de chegar', texto: 'Fica em um lugar fácil de chegar de carro.' },
]

export const EXEMPLOS_REGRAS = [
  { rotulo: 'Som baixo após as 22h', texto: 'Som baixo depois das 22h.' },
  { rotulo: 'Sem vidro na piscina', texto: 'Não leve copos ou garrafas de vidro para perto da piscina.' },
  { rotulo: 'Criança com adulto', texto: 'Crianças só entram na piscina com um adulto por perto.' },
  { rotulo: 'Limite de pessoas', texto: 'Respeite o limite de pessoas do espaço.' },
  { rotulo: 'Não aceita animais', texto: 'Não é permitido levar animais.', grupo: 'animais' },
  { rotulo: 'Aceita animais', texto: 'Pode levar animais, com cuidado e limpeza.', grupo: 'animais' },
  { rotulo: 'Não fumar dentro', texto: 'Não é permitido fumar nas áreas cobertas.' },
  { rotulo: 'Lixo ensacado', texto: 'Deixe o lixo ensacado antes de sair.' },
  { rotulo: 'Cuidar do espaço', texto: 'Quem reservou responde por danos ao espaço e aos móveis.' },
]

export const EXEMPLOS_AVISOS = [
  { rotulo: 'Avisar pelo chat', texto: 'Avise pelo chat do PoolDay quando estiver chegando.' },
  { rotulo: 'Caseiro recebe', texto: 'O caseiro recebe você no portão.' },
  { rotulo: 'Estacionar dentro', texto: 'Pode estacionar dentro do espaço.', grupo: 'carro' },
  { rotulo: 'Estacionar na rua', texto: 'Estacione na rua, sem bloquear o portão.', grupo: 'carro' },
  { rotulo: 'Levar toalhas', texto: 'Leve suas toalhas.' },
  { rotulo: 'Levar carvão', texto: 'Leve carvão e o que for usar na churrasqueira.' },
]

const linhas = texto => String(texto || '').split('\n')

export function temExemplo(texto, exemplo) {
  return linhas(texto).some(linha => linha.trim() === exemplo.texto)
}

// Toca uma vez: adiciona em uma linha nova. Toca de novo: tira. O que a pessoa escreveu fica.
export function alternarExemplo(texto, exemplo, lista = []) {
  if (temExemplo(texto, exemplo)) return linhas(texto).filter(linha => linha.trim() !== exemplo.texto).join('\n').trim()
  const contrarios = lista.filter(item => exemplo.grupo && item.grupo === exemplo.grupo).map(item => item.texto)
  const base = linhas(texto).filter(linha => !contrarios.includes(linha.trim())).join('\n').trimEnd()
  return base ? `${base}\n${exemplo.texto}` : exemplo.texto
}
