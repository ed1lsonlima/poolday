import { useEffect, useState } from 'react'
import { BadgeCheck, Camera, Clock, FileImage, ShieldAlert, Video } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatDateBR } from '../../lib/formatDate'
import { verificationStatus } from '../../lib/hostVerification'

const localDay = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Maceio' })
const LIMITE_MB = 50
const CAMPOS = [
  { id: 'doc_frente', titulo: 'Documento (frente)', ajuda: 'RG ou CNH, foto nítida da frente.', aceita: 'image/*', icone: FileImage },
  { id: 'doc_verso', titulo: 'Documento (verso)', ajuda: 'O verso do mesmo documento.', aceita: 'image/*', icone: FileImage },
  { id: 'selfie', titulo: 'Selfie com o documento', ajuda: 'Seu rosto e o documento aparecendo juntos.', aceita: 'image/*', icone: Camera },
  { id: 'video', titulo: 'Vídeo do espaço', ajuda: 'Vídeo curto (até 1 minuto) mostrando o portão e a piscina.', aceita: 'video/*', icone: Video },
]
const ERROS = {
  JA_ENVIADO: 'Seus documentos já foram enviados e estão em análise.',
  PIX_INVALIDO: 'Confira a chave Pix.',
  ARQUIVO_FALTANDO: 'Falta enviar algum arquivo. Confira os quatro itens.',
  SO_ANFITRIAO: 'A verificação é só para anfitriões.',
}

// Verificação do anfitrião pelo próprio site: documentos vão para uma pasta privada que só a administração do PoolDay abre.
export default function HostVerificationCard({ dueAt, verified, userId }) {
  const [envio, setEnvio] = useState(undefined)
  const [arquivos, setArquivos] = useState({})
  const [pix, setPix] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [progresso, setProgresso] = useState('')
  const [erro, setErro] = useState('')
  const { state, daysLeft } = verificationStatus(dueAt, verified)

  useEffect(() => {
    if (!userId) return
    supabase.from('verificacao_envios').select('status,motivo,enviado_em').eq('host_id', userId).maybeSingle()
      .then(({ data, error }) => setEnvio(error ? null : data))
  }, [userId])

  if (verified) return <section aria-label="Verificação" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 mb-6 flex items-center gap-3 text-emerald-900">
    <BadgeCheck size={22} className="shrink-0"/><p className="text-sm"><b>Conta verificada.</b> Seus documentos foram conferidos pelo PoolDay.</p>
  </section>
  if (envio === undefined) return null

  if (envio?.status === 'enviado') return <section aria-label="Verificação" className="rounded-2xl border border-sky-200 bg-sky-50 p-4 mb-6 flex items-start gap-3 text-sky-900">
    <Clock size={22} className="shrink-0 mt-0.5"/><div><p className="font-bold">Documentos em análise</p><p className="text-sm">Recebemos seus documentos em {formatDateBR(localDay(envio.enviado_em))}. Avisamos aqui no painel quando a conferência terminar.</p></div>
  </section>

  async function enviar(event) {
    event.preventDefault()
    setErro('')
    const faltando = CAMPOS.find(c => !arquivos[c.id])
    if (faltando) { setErro(`Falta: ${faltando.titulo}.`); return }
    const grande = CAMPOS.find(c => arquivos[c.id].size > LIMITE_MB * 1024 * 1024)
    if (grande) { setErro(`${grande.titulo}: o arquivo passa de ${LIMITE_MB} MB. Grave um vídeo mais curto ou mande uma foto menor.`); return }
    if (pix.trim().length < 3) { setErro('Informe sua chave Pix (no mesmo nome do documento).'); return }
    setEnviando(true)
    try {
      const caminhos = {}
      for (const [i, campo] of CAMPOS.entries()) {
        setProgresso(`Enviando ${i + 1} de ${CAMPOS.length}: ${campo.titulo.toLowerCase()}...`)
        const arquivo = arquivos[campo.id]
        const extensao = (arquivo.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'bin'
        const caminho = `${userId}/${campo.id}-${Date.now()}.${extensao}`
        const { error } = await supabase.storage.from('verificacao-anfitriao').upload(caminho, arquivo, { contentType: arquivo.type || undefined })
        if (error) throw new Error(`Não foi possível enviar ${campo.titulo.toLowerCase()}. Confira a internet e tente de novo.`)
        caminhos[campo.id] = caminho
      }
      setProgresso('Finalizando...')
      const { data, error } = await supabase.rpc('enviar_verificacao', { p_doc_frente: caminhos.doc_frente, p_doc_verso: caminhos.doc_verso, p_selfie: caminhos.selfie, p_video: caminhos.video, p_chave_pix: pix.trim() })
      if (error || data !== 'OK') throw new Error(ERROS[data] || 'Não foi possível concluir o envio. Tente de novo.')
      setEnvio({ status: 'enviado', enviado_em: new Date().toISOString() })
    } catch (e) { setErro(e.message) }
    finally { setEnviando(false); setProgresso('') }
  }

  const overdue = state === 'overdue'
  const cor = envio?.status === 'recusado' || overdue ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'
  return <section aria-label="Verificação de documentos" className={`rounded-2xl border p-4 sm:p-5 mb-6 ${cor}`}>
    <div className="flex items-start gap-3">
      <ShieldAlert size={22} className="shrink-0 mt-0.5 text-amber-600"/>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold text-gray-900">Verifique sua conta</h2>
        {envio?.status === 'recusado' && <p className="text-sm text-red-700 mt-1"><b>Sua verificação foi recusada:</b> {envio.motivo} Envie os arquivos de novo abaixo.</p>}
        {state === 'pending' && <p className="text-sm text-gray-700 mt-1">Envie até {formatDateBR(localDay(dueAt))} ({daysLeft === 1 ? 'falta 1 dia' : `faltam ${daysLeft} dias`}). Depois desse prazo, seu espaço para de receber novas reservas.</p>}
        {overdue && <p className="text-sm text-gray-700 mt-1">O prazo venceu e seu espaço não está recebendo novas reservas. As reservas que já existem continuam valendo.</p>}
        {state === 'none' && !envio && <p className="text-sm text-gray-700 mt-1">Anfitriões verificados passam mais confiança para os clientes.</p>}
        <form onSubmit={enviar} className="mt-4 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">{CAMPOS.map(({ id, titulo, ajuda, aceita, icone: Icone }) => <label key={id} className={`block rounded-xl border-2 border-dashed p-3 cursor-pointer bg-white ${arquivos[id] ? 'border-emerald-400' : 'border-gray-300'}`}>
            <span className="flex items-center gap-2 font-semibold text-sm text-gray-900"><Icone size={16} className="text-primary-500"/>{titulo}</span>
            <span className="block text-xs text-gray-500 mt-0.5">{ajuda}</span>
            <span className={`block text-xs mt-2 font-semibold truncate ${arquivos[id] ? 'text-emerald-700' : 'text-primary-600'}`}>{arquivos[id] ? `✓ ${arquivos[id].name}` : 'Toque para escolher ou tirar foto'}</span>
            <input type="file" accept={aceita} className="sr-only" disabled={enviando} onChange={e => setArquivos(atual => ({ ...atual, [id]: e.target.files?.[0] || null }))}/>
          </label>)}</div>
          <label className="block text-sm font-semibold text-gray-800">Chave Pix (no mesmo nome do documento)
            <input className="input-field mt-1" value={pix} onChange={e => setPix(e.target.value)} maxLength={140} placeholder="CPF, e-mail, telefone ou chave aleatória" disabled={enviando}/>
          </label>
          {erro && <p className="text-sm text-red-600">{erro}</p>}
          {progresso && <p className="text-sm text-primary-700">{progresso}</p>}
          <button className="btn-primary py-2.5 px-5 text-sm disabled:opacity-60" disabled={enviando}>{enviando ? 'Enviando...' : 'Enviar para verificação'}</button>
          <p className="text-xs text-gray-500">Seus documentos ficam numa pasta privada: só a equipe do PoolDay vê, apenas para confirmar sua identidade. Nada disso aparece para clientes.</p>
        </form>
      </div>
    </div>
  </section>
}
