import { useState } from 'react'
import { Check, MessageCircle, RotateCcw } from 'lucide-react'
import { ExportButton } from './AdminUI'
import { MODELOS, dataHora, linkListaEspera, telefoneBR } from '../../lib/listaEspera'

const PAGINA = 50
const dia = iso => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
const chave = id => `poolday:adm:lista-espera:${id}`
// O texto editado fica guardado neste aparelho: abrir o WhatsApp no celular pode recarregar a página.
const lerTexto = modelo => { try { return localStorage.getItem(chave(modelo.id)) || modelo.texto } catch { return modelo.texto } }
const pilula = ativo => `min-h-11 px-4 rounded-xl border-2 text-sm font-semibold ${ativo ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`

// Abre a conversa com a mensagem pronta. Quem envia é o Adm, no WhatsApp; por isso a marca de avisado é feita à mão.
export default function ListaEsperaAdmin({ abertos, lista, acting, onAction }) {
  const [modeloId, setModeloId] = useState(abertos ? 'abertura' : 'procura')
  const [textos, setTextos] = useState(() => Object.fromEntries(MODELOS.map(modelo => [modelo.id, lerTexto(modelo)])))
  const [soFaltam, setSoFaltam] = useState(false)
  const [limite, setLimite] = useState(PAGINA)
  const modelo = MODELOS.find(item => item.id === modeloId)
  const outro = MODELOS.find(item => item.id !== modeloId)
  const texto = textos[modeloId]
  const faltam = lista.filter(item => !item[modelo.campo])
  const visiveis = soFaltam ? faltam : lista

  function editar(valor) {
    setTextos(atual => ({ ...atual, [modeloId]: valor }))
    try { if (valor === modelo.texto) localStorage.removeItem(chave(modeloId)); else localStorage.setItem(chave(modeloId), valor) } catch { /* sem armazenamento, vale só nesta tela */ }
  }
  const marcar = (item, avisado) => onAction({ action: 'marcar_lista_espera', id: item.id, modelo: modeloId, avisado })

  return <div className="mt-4 border-t border-gray-100 pt-4">
    <div className="flex items-center justify-between gap-3"><p className="font-semibold text-gray-900">Lista de espera: {lista.length} {lista.length === 1 ? 'pessoa' : 'pessoas'}</p>
      <ExportButton rows={lista.map(({ id, nome, whatsapp, cidade, created_at }) => ({ id, nome, whatsapp, cidade, created_at }))} name="lista-de-espera"/></div>
    {lista.length === 0 ? <p className="text-sm text-gray-400 mt-1">Ninguém ainda.</p> : <>
      <div className="mt-4">
        <p className="text-sm font-semibold text-gray-700 mb-2">Mensagem do WhatsApp</p>
        <div className="grid grid-cols-2 sm:flex gap-2">{MODELOS.map(item => <button key={item.id} type="button" aria-pressed={item.id === modeloId} onClick={() => { setModeloId(item.id); setLimite(PAGINA) }} className={pilula(item.id === modeloId)}>{item.titulo}</button>)}</div>
        {modeloId === 'abertura' && !abertos && <p role="alert" className="mt-3 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3"><b>As reservas ainda estão fechadas.</b> Esta mensagem diz que já abriram. Abra para clientes antes de enviar.</p>}
        <textarea aria-label="Texto da mensagem" className="input-field mt-3 min-h-40 sm:min-h-28 text-sm" maxLength={1000} value={texto} onChange={event => editar(event.target.value)}/>
        <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs text-gray-500"><span><b>{'{nome}'}</b> vira o primeiro nome de cada pessoa.</span>
          {texto !== modelo.texto && <button type="button" onClick={() => editar(modelo.texto)} className="min-h-11 inline-flex items-center gap-1 font-semibold text-primary-600"><RotateCcw size={13}/>Voltar ao texto original</button>}</div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-gray-700"><b>{lista.length - faltam.length}</b> de {lista.length} com a marca de avisado</p>
        <label className="min-h-11 inline-flex items-center gap-2 text-gray-600"><input type="checkbox" checked={soFaltam} onChange={event => setSoFaltam(event.target.checked)}/>Mostrar só quem falta</label>
      </div>
      <p className="text-xs text-gray-500">O botão só abre a conversa. Depois de tocar em enviar no WhatsApp, volte e marque como avisado.</p>
      {visiveis.length === 0 && <p className="text-sm text-gray-500 py-4">Todos já estão marcados nesta mensagem.</p>}
      <ul className="divide-y divide-gray-100 mt-2">{visiveis.slice(0, limite).map(item => {
        const link = linkListaEspera({ whatsapp: item.whatsapp, nome: item.nome, texto })
        const avisado = item[modelo.campo]
        return <li key={item.id} className="py-3 sm:flex sm:items-center sm:justify-between gap-4 text-sm">
          <div className="min-w-0"><b className="block truncate">{item.nome}</b>
            <span className="block text-xs text-gray-500">{telefoneBR(item.whatsapp)}{item.cidade ? ` · ${item.cidade}` : ''} · entrou em {dia(item.created_at)}</span>
            {avisado && <span className="block text-xs font-semibold text-emerald-700 mt-0.5">Avisado em {dataHora(avisado)}</span>}
            {item[outro.campo] && <span className="block text-xs text-gray-400 mt-0.5">“{outro.titulo}”: avisado em {dataHora(item[outro.campo])}</span>}</div>
          <div className="mt-2 sm:mt-0 flex flex-wrap gap-2 shrink-0">
            {link ? <a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Chamar ${item.nome} no WhatsApp`} className="min-h-11 inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-700 px-3 text-xs font-semibold text-white hover:bg-emerald-800"><MessageCircle size={15}/>Chamar no WhatsApp</a>
              : <span className="min-h-11 inline-flex items-center text-xs text-red-600">{texto.trim() ? 'Número incompleto' : 'Escreva a mensagem'}</span>}
            <button type="button" disabled={acting} onClick={() => marcar(item, !avisado)} aria-label={avisado ? `Desfazer a marca de ${item.nome}` : `Marcar ${item.nome} como avisado`} className="min-h-11 inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-gray-200 px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">{avisado ? <><RotateCcw size={14}/>Desfazer</> : <><Check size={15}/>Marcar como avisado</>}</button>
          </div></li>
      })}</ul>
      {visiveis.length > limite && <button type="button" onClick={() => setLimite(atual => atual + PAGINA)} className="btn-secondary w-full mt-2 text-sm">Mostrar mais ({visiveis.length - limite})</button>}
    </>}
  </div>
}
