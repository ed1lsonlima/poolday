import { whatsappNumber } from './avisoAprovacao.js'

// Mensagens prontas para a lista de espera. O Adm pode editar antes; {nome} vira o primeiro nome da pessoa.
export const MODELOS = [
  { id: 'procura', campo: 'procura_avisado_em', titulo: 'Saber o que procura',
    texto: 'Oi, {nome}! Tudo bem? Aqui é o Edilson, fundador do PoolDay. Você deixou seu contato para saber quando as reservas abrirem. Ainda estamos cadastrando os primeiros espaços. Você procura para qual cidade, data, quantas pessoas e até que valor?' },
  { id: 'abertura', campo: 'abertura_avisado_em', titulo: 'Reservas abertas',
    texto: 'Oi, {nome}! Aqui é o Edilson, do PoolDay. As reservas já abriram! Veja os espaços disponíveis: https://www.pooldaybr.com/explorar. Se precisar de ajuda para escolher, me chame por aqui.' },
]

export function primeiroNome(nome) {
  const primeiro = String(nome || '').trim().split(/\s+/)[0] || ''
  return primeiro && primeiro.charAt(0).toLocaleUpperCase('pt-BR') + primeiro.slice(1).toLocaleLowerCase('pt-BR')
}

export function mensagemPara(texto, nome) {
  const primeiro = primeiroNome(nome)
  return primeiro ? texto.replaceAll('{nome}', () => primeiro) : texto.replace(/,?\s*\{nome\}/g, '')
}

export function linkListaEspera({ whatsapp, nome, texto }) {
  const numero = whatsappNumber(whatsapp)
  return numero && texto.trim() ? `https://wa.me/${numero}?text=${encodeURIComponent(mensagemPara(texto.trim(), nome))}` : null
}

// (82) 99999-0000 ou (82) 3333-0000, com ou sem o 55 na lista.
export function telefoneBR(whatsapp) {
  const numero = whatsappNumber(whatsapp)?.slice(2)
  return numero ? `(${numero.slice(0, 2)}) ${numero.slice(2, -4)}-${numero.slice(-4)}` : String(whatsapp || '')
}

export const dataHora = iso => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(', ', ' às ')
