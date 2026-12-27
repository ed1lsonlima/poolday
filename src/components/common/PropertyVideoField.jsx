import { useEffect, useRef, useState } from 'react'
import { Trash2, Video } from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'
import { prepareVideo, removeVideo, uploadVideo } from '../../lib/propertyVideo'

export default function PropertyVideoField({ userId, value, onChange, onBusy }) {
  const [status, setStatus] = useState(null) // null | { progress } | { sending: true }
  const job = useRef(null)
  const busy = status !== null

  // Sair da tela no meio cancela o preparo.
  useEffect(() => () => { job.current?.abort(); onBusy?.(false) }, [])

  async function choose(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || busy) return
    const controller = new AbortController()
    job.current = controller
    setStatus({ progress: 0 }); onBusy?.(true)
    try {
      const { blob, trimmed, muted } = await prepareVideo(file, { signal: controller.signal, onProgress: progress => { if (!controller.signal.aborted) setStatus({ progress }) } })
      if (controller.signal.aborted) return
      setStatus({ sending: true })
      const url = await uploadVideo(supabase, userId, blob)
      if (controller.signal.aborted) { removeVideo(supabase, url); return }
      onChange(url)
      toast.success(trimmed ? 'Vídeo adicionado! Usamos o primeiro minuto.' : muted ? 'Vídeo adicionado, sem o som.' : 'Vídeo adicionado!')
    } catch (error) {
      if (!controller.signal.aborted) toast.error(error.message, { duration: 6000 })
    } finally {
      if (job.current === controller) { job.current = null; setStatus(null); onBusy?.(false) }
    }
  }

  function cancel() { job.current?.abort(); job.current = null; setStatus(null); onBusy?.(false) }
  function remove() { removeVideo(supabase, value); onChange(null) }

  return <div>
    <div className="flex items-center gap-2"><Video size={20} className="text-primary-500"/><h2 className="font-bold text-gray-800">Vídeo do espaço <span className="font-normal text-gray-500 text-sm">(opcional)</span></h2></div>
    <p className="text-xs text-gray-500 mt-1 mb-3">Até 1 minuto, mostrando a piscina e a área de lazer. Não mostre placa, telefone nem o número da casa.</p>
    {value ? <div>
      <video src={value} controls playsInline preload="metadata" className="w-full max-h-72 rounded-xl bg-black"/>
      <button type="button" onClick={remove} className="mt-2 py-2 inline-flex items-center gap-1.5 text-sm font-semibold text-red-600"><Trash2 size={16}/>Remover vídeo</button>
    </div> : busy ? <div role="status" className="rounded-xl border border-primary-100 bg-primary-50 p-4">
      <p className="text-sm font-semibold text-primary-800">{status.sending ? 'Enviando o vídeo...' : `Preparando o vídeo... ${status.progress}%`}</p>
      <div className="h-2 rounded-full bg-white mt-2 overflow-hidden"><div className={`h-full bg-primary-500 transition-all ${status.sending ? 'animate-pulse' : ''}`} style={{ width: `${status.sending ? 100 : status.progress}%` }}/></div>
      <p className="text-xs text-gray-600 mt-2">Deixe esta tela aberta até terminar.</p>
      <button type="button" onClick={cancel} className="mt-1 py-2 text-sm font-semibold text-gray-600 underline">Cancelar</button>
    </div> : <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 py-5 cursor-pointer text-sm font-semibold text-gray-600 hover:border-primary-400 hover:bg-primary-50 focus-within:border-primary-500">
      <Video size={20} className="text-gray-400"/>Adicionar vídeo
      <input type="file" accept="video/*" aria-label="Adicionar vídeo do espaço" className="sr-only" onChange={choose}/>
    </label>}
  </div>
}
