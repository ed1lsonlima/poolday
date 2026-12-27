import { useEffect, useState } from 'react'
import { BadgeCheck, Clock, ShieldAlert, Video } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatDateBR } from '../../lib/formatDate'
import { verificationStatus } from '../../lib/hostVerification'
import { prepareVideo } from '../../lib/propertyVideo'

const localDay = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Maceio' })
const ERROS = {
  JA_ENVIADO: 'Seu vídeo já foi enviado e está em análise.',
  PIX_INVALIDO: 'Confira a chave Pix.',
  ARQUIVO_FALTANDO: 'O vídeo não chegou. Tente enviar de novo.',
  SO_ANFITRIAO: 'A verificação é só para anfitriões.',
}

// Verificação do anfitrião pelo próprio site: o vídeo vai para uma pasta privada que só a administração do PoolDay abre.
export default function HostVerificationCard({ dueAt, verified, userId }) {
  const [envio, setEnvio] = useState(undefined)
  const [video, setVideo] = useState(null)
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
    <BadgeCheck size={22} className="shrink-0"/><p className="text-sm"><b>Conta verificada.</b> Seu vídeo foi conferido pelo PoolDay.</p>
  </section>
  if (envio === undefined) return null

  if (envio?.status === 'enviado') return <section aria-label="Verificação" className="rounded-2xl border border-sky-200 bg-sky-50 p-4 mb-6 flex items-start gap-3 text-sky-900">
    <Clock size={22} className="shrink-0 mt-0.5"/><div><p className="font-bold">Vídeo em análise</p><p className="text-sm">Recebemos seu vídeo em {formatDateBR(localDay(envio.enviado_em))}. Avisamos aqui no painel quando a conferência terminar.</p></div>
  </section>

  async function enviar(event) {
    event.preventDefault()
    setErro('')
    if (!video) { setErro('Escolha o vídeo da piscina.'); return }
    if (pix.trim().length < 3) { setErro('Informe sua chave Pix (no seu nome).'); return }
    setEnviando(true)
    try {
      setProgresso('Preparando o vídeo... 0%')
      const { blob } = await prepareVideo(video, { onProgress: valor => setProgresso(`Preparando o vídeo... ${valor}%`) })
      setProgresso('Enviando o vídeo...')
      const caminho = `${userId}/video-${Date.now()}.mp4`
      const envioArquivo = await supabase.storage.from('verificacao-anfitriao').upload(caminho, blob, { contentType: 'video/mp4' })
      if (envioArquivo.error) throw new Error('Não foi possível enviar o vídeo. Confira a internet e tente de novo.')
      const { data, error } = await supabase.rpc('enviar_verificacao_video', { p_video: caminho, p_chave_pix: pix.trim() })
      if (error || data !== 'OK') throw new Error(ERROS[data] || 'Não foi possível concluir o envio. Tente de novo.')
      setEnvio({ status: 'enviado', enviado_em: new Date().toISOString() })
    } catch (e) { setErro(e.message) }
    finally { setEnviando(false); setProgresso('') }
  }

  const overdue = state === 'overdue'
  const cor = envio?.status === 'recusado' || overdue ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'
  return <section aria-label="Verificação da conta" className={`rounded-2xl border p-4 sm:p-5 mb-6 ${cor}`}>
    <div className="flex items-start gap-3">
      <ShieldAlert size={22} className="shrink-0 mt-0.5 text-amber-600"/>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold text-gray-900">Envie um vídeo da piscina</h2>
        {envio?.status === 'recusado' && <p className="text-sm text-red-700 mt-1"><b>Sua verificação foi recusada:</b> {envio.motivo} Envie o vídeo de novo abaixo.</p>}
        {state === 'pending' && <p className="text-sm text-gray-700 mt-1">Envie até {formatDateBR(localDay(dueAt))} ({daysLeft === 1 ? 'falta 1 dia' : `faltam ${daysLeft} dias`}). Depois desse prazo, seu espaço para de receber novas reservas.</p>}
        {overdue && <p className="text-sm text-gray-700 mt-1">O prazo venceu e seu espaço não está recebendo novas reservas. As reservas que já existem continuam valendo.</p>}
        {state === 'none' && !envio && <p className="text-sm text-gray-700 mt-1">Anfitriões verificados passam mais confiança para os clientes.</p>}
        <form onSubmit={enviar} className="mt-4 space-y-3">
          <label className={`block rounded-xl border-2 border-dashed p-4 cursor-pointer bg-white focus-within:border-primary-500 ${video ? 'border-emerald-400' : 'border-gray-300'}`}>
            <span className="flex items-center gap-2 font-semibold text-sm text-gray-900"><Video size={18} className="text-primary-500"/>Vídeo de até 1 minuto</span>
            <span className="block text-xs text-gray-500 mt-0.5">Mostre a piscina e a área em volta. Pode ser gravado pelo celular.</span>
            <span className={`block text-xs mt-2 font-semibold truncate ${video ? 'text-emerald-700' : 'text-primary-600'}`}>{video ? `✓ ${video.name}` : 'Toque para gravar ou escolher o vídeo'}</span>
            <input type="file" accept="video/*" className="sr-only" disabled={enviando} onChange={e => setVideo(e.target.files?.[0] || null)}/>
          </label>
          <label className="block text-sm font-semibold text-gray-800">Chave Pix (no seu nome)
            <input className="input-field mt-1" value={pix} onChange={e => setPix(e.target.value)} maxLength={140} placeholder="CPF, e-mail, telefone ou chave aleatória" disabled={enviando}/>
          </label>
          {erro && <p className="text-sm text-red-600">{erro}</p>}
          {progresso && <p className="text-sm text-primary-700">{progresso}</p>}
          <button className="btn-primary py-2.5 px-5 text-sm disabled:opacity-60" disabled={enviando}>{enviando ? 'Enviando...' : 'Enviar para verificação'}</button>
          <p className="text-xs text-gray-500">Só a equipe do PoolDay vê esse vídeo e a chave Pix. Eles servem para confirmar que o espaço existe e não aparecem para clientes.</p>
        </form>
      </div>
    </div>
  </section>
}
