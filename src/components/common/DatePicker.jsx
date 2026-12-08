import { useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, X, Sun } from 'lucide-react'
import BookingCalendar, { normalizeBookingDate } from './BookingCalendar'

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dataDe = valor => new Date(`${valor}T12:00:00`)

// Próximo dia da semana a partir de hoje (0 = domingo, 6 = sábado), contando hoje.
function proximo(diaDaSemana, semanasDepois = 0) {
  const d = new Date(); d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + ((diaDaSemana - d.getDay() + 7) % 7) + semanasDepois * 7)
  return iso(d)
}

function atalhos() {
  const sabado = proximo(6)
  const domingo = proximo(0)
  return [
    { rotulo: 'Este sábado', valor: sabado },
    { rotulo: 'Este domingo', valor: domingo < sabado ? proximo(0, 1) : domingo },
    { rotulo: 'Sábado que vem', valor: proximo(6, 1) },
  ]
}

const curta = valor => dataDe(valor).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

export default function DatePicker({ value, onChange, label = 'Data da reserva' }) {
  const dialog = useRef(null)
  const dialogId = useId()
  const [opening, setOpening] = useState(0)
  const [open, setOpen] = useState(false)
  const selectedValue = normalizeBookingDate(value)
  const display = selectedValue
    ? dataDe(selectedValue).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
    : 'Escolha uma data'
  const grande = selectedValue
    ? dataDe(selectedValue).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
    : 'Escolha o seu dia'

  const escolher = data => {
    onChange(data)
    // Fecha logo depois, para a pessoa ver o dia marcado.
    setTimeout(() => dialog.current?.close(), 220)
  }

  return <>
    <button type="button" className="input-field flex items-center gap-3 text-left" aria-label={`${label}: ${display}`} aria-haspopup="dialog" aria-expanded={open} aria-controls={dialogId} onClick={() => { setOpening(n => n + 1); setOpen(true); dialog.current.showModal() }}>
      <CalendarDays size={20} className="text-primary-500 shrink-0" /><span className={`truncate first-letter:uppercase ${selectedValue ? 'text-gray-900 font-medium' : 'text-gray-500'}`}>{display}</span>
    </button>
    {createPortal(<dialog id={dialogId} ref={dialog} className="date-dialog" aria-label={label} onClose={() => setOpen(false)} onClick={event => { if (event.target === dialog.current) dialog.current.close() }}>
      <div className="relative overflow-hidden bg-gradient-to-br from-primary-600 via-primary-500 to-blue-400 px-5 pt-5 pb-6 text-white">
        <span className="absolute -top-10 -right-8 w-32 h-32 rounded-full bg-white/10" aria-hidden="true" />
        <span className="absolute -bottom-12 left-10 w-24 h-24 rounded-full bg-white/10" aria-hidden="true" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest font-bold text-white/80 flex items-center gap-1.5"><Sun size={14} /> Seu dia de lazer</p>
            <h2 className="font-extrabold text-2xl mt-1.5 leading-tight first-letter:uppercase">{grande}</h2>
          </div>
          <button type="button" className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0" aria-label="Fechar calendário" onClick={() => dialog.current.close()}><X size={18}/></button>
        </div>
      </div>
      <div className="p-5">
        <div className="grid grid-cols-3 gap-2 mb-4">
          {atalhos().map(a => (
            <button key={a.rotulo} type="button" onClick={() => escolher(a.valor)}
              className={`flex flex-col items-center px-1 py-2 rounded-2xl text-xs font-semibold border-2 transition-colors ${selectedValue === a.valor ? 'bg-primary-500 border-primary-500 text-white' : 'border-gray-200 text-gray-700 hover:border-primary-300 hover:text-primary-700'}`}>
              <span>{a.rotulo}</span>
              <span className={`font-medium ${selectedValue === a.valor ? 'text-white/80' : 'text-gray-400'}`}>{curta(a.valor)}</span>
            </button>
          ))}
        </div>
        <BookingCalendar key={opening} value={selectedValue} onChange={escolher} legenda={false} semMoldura />
        {value && <button type="button" className="mt-3 text-sm text-gray-500 hover:text-gray-800 font-semibold underline underline-offset-4" onClick={() => { onChange(''); dialog.current.close() }}>Limpar data</button>}
      </div>
    </dialog>, document.body)}
  </>
}
