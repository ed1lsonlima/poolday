import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { diasDoMes, mascaraData, mudarMes, nomeMes, paraBR, paraISO } from '../../lib/dataBR'

const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Maceio' })
const botao = 'w-11 h-11 rounded-xl inline-flex items-center justify-center text-gray-600 hover:bg-gray-100'

// O campo de data do navegador segue o idioma do navegador (mm/dd/aaaa em inglês). Este é sempre dd/mm/aaaa.
export default function CampoData({ id, label, value, onChange, min, max, required = false }) {
  const [texto, setTexto] = useState(() => paraBR(value))
  const [saiu, setSaiu] = useState(false)
  const [mes, setMes] = useState(null)
  const campo = useRef(null)
  const calendario = useRef(null)
  const digitada = paraISO(texto)
  const erro = !texto ? '' : !digitada ? 'Use dia, mês e ano: dd/mm/aaaa' : min && digitada < min ? `Use ${paraBR(min)} ou depois` : max && digitada > max ? `Use ${paraBR(max)} ou antes` : ''

  useEffect(() => { campo.current?.setCustomValidity(erro) }, [erro])

  const serve = iso => iso && !(min && iso < min) && !(max && iso > max)
  function escrever(valor) {
    const novo = mascaraData(valor)
    setTexto(novo); setSaiu(false)
    const iso = paraISO(novo)
    onChange(serve(iso) ? iso : '')
  }
  function escolher(iso) { setTexto(paraBR(iso)); onChange(iso); calendario.current.close() }

  return <div className="min-w-0">
    <div className="relative">
      <input ref={campo} id={id} type="text" inputMode="numeric" autoComplete="off" placeholder="dd/mm/aaaa" maxLength={10} required={required} aria-label={label} aria-invalid={Boolean(saiu && erro)}
        className="input-field !pr-11" value={texto} onChange={event => escrever(event.target.value)} onBlur={() => setSaiu(true)}/>
      <button type="button" aria-label={`Abrir calendário: ${label}`} onClick={() => { setMes(((serve(digitada) && digitada) || max || hoje()).slice(0, 7)); calendario.current.showModal() }} className="absolute inset-y-0 right-0 w-11 inline-flex items-center justify-center text-primary-600"><CalendarDays size={18}/></button>
    </div>
    {saiu && erro && <p role="alert" className="text-xs text-red-600 mt-1">{erro}</p>}
    {/* Pode abrir por cima de outra janela: fechar o calendário não pode fechar a janela de baixo. */}
    {createPortal(<dialog ref={calendario} aria-label={label} className="date-dialog" onCancel={event => event.stopPropagation()} onClose={event => { event.stopPropagation() }} onClick={event => { event.stopPropagation(); if (event.target === calendario.current) calendario.current.close() }}>
      {mes && <div className="p-5">
        <div className="flex items-center justify-between gap-2"><h2 className="font-bold text-gray-900">{label}</h2><button type="button" aria-label="Fechar calendário" onClick={() => calendario.current.close()} className={botao}><X size={18}/></button></div>
        <div className="flex items-center justify-between mt-2"><button type="button" aria-label="Mês anterior" onClick={() => setMes(mudarMes(mes, -1))} className={botao}><ChevronLeft size={20}/></button><p aria-live="polite" className="font-semibold first-letter:uppercase">{nomeMes(mes)}</p><button type="button" aria-label="Próximo mês" onClick={() => setMes(mudarMes(mes, 1))} className={botao}><ChevronRight size={20}/></button></div>
        <div className="grid grid-cols-7 text-center mt-2">{['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((dia, i) => <span key={i} aria-hidden="true" className="text-xs font-semibold text-gray-400 py-2">{dia}</span>)}
          {diasDoMes(mes).map((iso, i) => iso ? <button key={iso} type="button" disabled={!serve(iso)} aria-label={paraBR(iso)} aria-pressed={iso === digitada} onClick={() => escolher(iso)} className={`h-11 rounded-xl text-sm ${iso === digitada ? 'bg-primary-500 text-white font-bold' : iso === hoje() ? 'border border-primary-300 text-primary-700 font-semibold' : 'text-gray-800 hover:bg-primary-50'} disabled:text-gray-300 disabled:hover:bg-transparent`}>{Number(iso.slice(8))}</button> : <span key={`v${i}`}/>)}</div>
      </div>}
    </dialog>, document.body)}
  </div>
}
