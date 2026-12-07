import { useState } from 'react'
import { DoorClosed, DoorOpen } from 'lucide-react'
import { ExportButton } from './AdminUI'

const dia = iso => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
const zap = numero => `(${numero.slice(-11, -9)}) ${numero.slice(-9, -4)}-${numero.slice(-4)}`

// Abre ou fecha as reservas para clientes e mostra quem pediu para ser avisado.
export default function PreLancamento({ abertos, lista, acting, onAction }) {
  const [motivo, setMotivo] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const Icone = abertos ? DoorOpen : DoorClosed
  async function trocar(event) {
    event.preventDefault()
    if (await onAction({ action: 'definir_clientes_abertos', abertos: !abertos, reason: motivo.trim() })) { setConfirmando(false); setMotivo('') }
  }
  return <section className="bg-white border border-gray-100 rounded-3xl p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className={`w-11 h-11 rounded-2xl flex items-center justify-center ${abertos ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}><Icone size={22}/></span>
        <div><h2 className="font-bold text-gray-900">Reservas de clientes: {abertos ? 'abertas' : 'fechadas'}</h2>
          <p className="text-sm text-gray-500">{abertos ? 'Clientes podem se cadastrar e reservar.' : 'Só anfitriões se cadastram. Clientes deixam o WhatsApp na lista de espera. Você (Adm) ainda consegue reservar para testes.'}</p></div>
      </div>
      {!confirmando && <button type="button" onClick={() => setConfirmando(true)} className={`text-sm font-semibold px-4 py-2 rounded-xl ${abertos ? 'border border-red-200 text-red-600' : 'btn-primary'}`}>{abertos ? 'Fechar para clientes' : 'Abrir para clientes'}</button>}
    </div>
    {confirmando && <form onSubmit={trocar} className="mt-4 flex flex-col sm:flex-row gap-2">
      <input className="input-field flex-1" value={motivo} onChange={e => setMotivo(e.target.value)} minLength={5} maxLength={500} required placeholder={abertos ? 'Motivo (ex.: pausa para ajustes)' : 'Motivo (ex.: lançamento com 8 espaços)'}/>
      <button className="btn-primary px-4 disabled:opacity-60" disabled={acting}>Confirmar</button>
      <button type="button" className="btn-secondary px-4" onClick={() => setConfirmando(false)}>Cancelar</button>
    </form>}
    <div className="mt-4 border-t border-gray-100 pt-4">
      <div className="flex items-center justify-between gap-3"><p className="font-semibold text-gray-900">Lista de espera: {lista.length} {lista.length === 1 ? 'pessoa' : 'pessoas'}</p><ExportButton rows={lista} name="lista-de-espera"/></div>
      {lista.length > 0 ? <ul className="divide-y divide-gray-100 mt-2 max-h-64 overflow-y-auto">{lista.slice(0, 100).map(item => <li key={item.id} className="py-2 flex justify-between gap-3 text-sm">
        <span className="min-w-0"><b className="block truncate">{item.nome}</b><span className="text-xs text-gray-500">{zap(item.whatsapp)}{item.cidade ? ` · ${item.cidade}` : ''}</span></span>
        <span className="text-xs text-gray-400 shrink-0">{dia(item.created_at)}</span></li>)}</ul>
        : <p className="text-sm text-gray-400 mt-1">Ninguém ainda.</p>}
    </div>
  </section>
}
