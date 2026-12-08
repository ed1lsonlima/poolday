import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BellRing, Waves } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import CidadeBusca from './CidadeBusca'

const ERROS = {
  NOME_INVALIDO: 'Informe seu nome.',
  WHATSAPP_INVALIDO: 'Confira o WhatsApp com DDD. Ex.: (82) 99999-9999.',
  TENTE_DEPOIS: 'Muita gente se cadastrando agora. Tente de novo em 1 minuto.',
}

// Formulário "me avise quando abrir" para clientes, enquanto as reservas estão fechadas.
export default function ListaEspera({ compacto = false }) {
  const [form, setForm] = useState({ nome: '', whatsapp: '', cidade: '' })
  const [estado, setEstado] = useState('livre')
  const [erro, setErro] = useState('')
  async function enviar(event) {
    event.preventDefault()
    setEstado('enviando'); setErro('')
    const { data, error } = await supabase.rpc('entrar_lista_espera', { p_nome: form.nome, p_whatsapp: form.whatsapp, p_cidade: form.cidade })
    if (error || data !== 'OK') { setErro(ERROS[data] || 'Não foi possível enviar agora. Tente de novo.'); setEstado('livre'); return }
    setEstado('pronto')
  }
  if (estado === 'pronto') return <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-emerald-900">
    <p className="font-bold">Pronto! Você está na lista.</p>
    <p className="text-sm mt-1">Assim que as reservas abrirem na sua região, avisamos você pelo WhatsApp.</p>
  </div>
  return <form onSubmit={enviar} className={`rounded-2xl bg-white border border-gray-100 shadow-sm ${compacto ? 'p-4' : 'p-5 sm:p-6'} space-y-3 text-left`}>
    <div className="flex items-start gap-3">
      <span className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0"><BellRing size={20}/></span>
      <div><p className="font-bold text-gray-900">As reservas abrem em breve</p>
        <p className="text-sm text-gray-600">Estamos cadastrando as primeiras piscinas e chácaras. Deixe seu WhatsApp e seja avisado quando abrir.</p></div>
    </div>
    <div className="grid sm:grid-cols-3 gap-2">
      <input className="input-field" placeholder="Seu nome" autoComplete="name" value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} required maxLength={80}/>
      <input className="input-field" placeholder="WhatsApp com DDD" type="tel" autoComplete="tel" value={form.whatsapp} onChange={e => setForm({ ...form, whatsapp: e.target.value })} required/>
      <CidadeBusca texto={form.cidade} onTexto={cidade => setForm(f => ({ ...f, cidade }))} onEscolher={c => setForm(f => ({ ...f, cidade: `${c.nome}, ${c.uf}` }))} placeholder="Sua cidade (opcional)" ariaLabel="Sua cidade"/>
    </div>
    {erro && <p className="text-sm text-red-600">{erro}</p>}
    <div className="flex flex-wrap items-center gap-3">
      <button className="btn-primary py-2.5 px-5 text-sm disabled:opacity-60" disabled={estado === 'enviando'}>{estado === 'enviando' ? 'Enviando...' : 'Quero ser avisado'}</button>
      <Link to="/seja-anfitriao" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600"><Waves size={16}/>Tem piscina ou chácara? Anuncie grátis</Link>
    </div>
    <p className="text-xs text-gray-400">Usamos seu WhatsApp só para avisar sobre a abertura do PoolDay.</p>
  </form>
}
