import { useState } from 'react'
import { BadgeCheck, ShieldCheck, X } from 'lucide-react'

const dia = iso => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
const TITULOS = { doc_frente: 'Documento (frente)', doc_verso: 'Documento (verso)', selfie: 'Selfie com o documento', video: 'Vídeo do espaço' }

// Fila de verificações enviadas pelo site. Abrir o vídeo fica registrado na auditoria.
export default function VerificacaoFila({ verificacoes, usersById, acting, onAction, onOpen }) {
  const [aberta, setAberta] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [carregando, setCarregando] = useState(null)
  const fila = verificacoes.filter(item => item.status === 'enviado')
  async function abrir(hostId) {
    setCarregando(hostId)
    const detalhe = await onOpen(hostId)
    setCarregando(null)
    if (detalhe) { setAberta(detalhe); setMotivo('') }
  }
  async function decidir(aprovar) {
    if (await onAction({ action: 'decidir_verificacao', id: aberta.host_id, aprovar, reason: motivo.trim() })) setAberta(null)
  }
  return <section className="bg-white border border-gray-100 rounded-3xl p-4 sm:p-5">
    <h2 className="font-bold text-gray-900 flex items-center gap-2"><ShieldCheck size={18} className="text-primary-500"/>Verificações para analisar {fila.length > 0 && <span className="text-xs bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">{fila.length}</span>}</h2>
    {fila.length === 0 ? <p className="text-sm text-gray-400 mt-2">Nenhuma verificação esperando.</p> : <ul className="divide-y divide-gray-100 mt-2">{fila.map(item => {
      const pessoa = usersById.get(item.host_id)
      return <li key={item.host_id} className="py-3 flex flex-wrap items-center justify-between gap-3">
        <span className="min-w-0"><b className="block truncate text-gray-900">{pessoa?.name || 'Anfitrião'}</b><span className="text-xs text-gray-500">{[pessoa?.city, pessoa?.state].filter(Boolean).join(' / ')} · enviado em {dia(item.enviado_em)}</span></span>
        <button type="button" onClick={() => abrir(item.host_id)} disabled={carregando === item.host_id} className="btn-primary text-sm py-2 px-4 disabled:opacity-60">{carregando === item.host_id ? 'Abrindo...' : 'Ver vídeo'}</button>
      </li>
    })}</ul>}

    {aberta && <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-3" onClick={() => !acting && setAberta(null)}>
      <div className="bg-white rounded-3xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-5" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-4">
          <div><p className="text-xs font-bold uppercase text-primary-600">Verificação</p><h3 className="font-bold text-xl text-gray-900">{usersById.get(aberta.host_id)?.name || 'Anfitrião'}</h3>
            <p className="text-sm text-gray-600 mt-1">Chave Pix: <b className="select-all">{aberta.chave_pix}</b> · deve estar no nome do anfitrião.</p></div>
          <button type="button" aria-label="Fechar" onClick={() => setAberta(null)} className="p-2 rounded-xl hover:bg-gray-100"><X size={20}/></button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">{Object.entries(TITULOS).filter(([campo]) => campo === 'video' || aberta[campo]).map(([campo, titulo]) => <figure key={campo} className="border border-gray-100 rounded-2xl p-2">
          <figcaption className="text-xs font-semibold text-gray-600 mb-1">{titulo}</figcaption>
          {!aberta.arquivos?.[campo] ? <p className="text-sm text-red-600">Arquivo não encontrado.</p>
            : campo === 'video' ? <video src={aberta.arquivos[campo]} controls className="w-full rounded-xl bg-black max-h-72"/>
            : <a href={aberta.arquivos[campo]} target="_blank" rel="noreferrer"><img src={aberta.arquivos[campo]} alt={titulo} className="w-full rounded-xl object-contain max-h-72 bg-gray-50"/></a>}
        </figure>)}</div>
        <p className="text-xs text-gray-400 mt-3">Os links valem por 10 minutos. Esta consulta ficou registrada na auditoria.</p>
        <div className="mt-4 space-y-2">
          <input className="input-field" value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={500} placeholder="Motivo (obrigatório para recusar; o anfitrião vai ler)"/>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={acting} onClick={() => decidir(true)} className="btn-primary inline-flex items-center gap-2 px-5 disabled:opacity-60"><BadgeCheck size={16}/>Aprovar e marcar verificado</button>
            <button type="button" disabled={acting || motivo.trim().length < 5} onClick={() => decidir(false)} className="rounded-xl border border-red-200 text-red-600 font-semibold px-5 py-2.5 disabled:opacity-40">Recusar</button>
          </div>
        </div>
      </div>
    </div>}
  </section>
}
