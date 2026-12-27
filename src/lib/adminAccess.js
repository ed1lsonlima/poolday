// Código do aplicativo autenticador na área do dono: desligado a pedido do dono (dez/2026).
// Para voltar a pedir: mude para true e recrie no banco as regras com aal2
// (antes de 20261226121000_admin_sem_autenticador.sql).
export const EXIGIR_CODIGO_ADMIN = false

// A administração só abre com login feito pelo Google. A senha comum do site não serve.
export function entrouComGoogle(metodos) {
  return Array.isArray(metodos) && metodos.some(item => (item?.method ?? item) === 'oauth')
}
