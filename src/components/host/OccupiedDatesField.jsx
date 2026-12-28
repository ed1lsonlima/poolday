import { useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import GreenCheck from '../common/GreenCheck'
import { MONTHS, WEEKDAYS, monthCells, toKey, validOccupiedDates } from '../../lib/calendar'

// Pergunta do cadastro: dias que o anfitrião já tem ocupados fora da plataforma.
export default function OccupiedDatesField({ dates, onDates, none, onNone, availableDays }) {
  const now = new Date()
  const today = toKey(now)
  const [cursor, setCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1))
  const selected = new Set(validOccupiedDates(dates, availableDays))
  const firstMonth = cursor <= new Date(now.getFullYear(), now.getMonth(), 1)
  const move = months => setCursor(current => new Date(current.getFullYear(), current.getMonth() + months, 1))

  function toggle(key) {
    onNone(false)
    onDates(selected.has(key) ? [...selected].filter(item => item !== key) : [...selected, key])
  }

  return <div>
    <div className="flex items-center gap-2 mb-1"><CalendarDays size={19} className="text-primary-500"/><h2 className="font-bold text-gray-800">Você já tem algum dia ocupado?</h2></div>
    <p className="text-xs text-gray-500 mb-4">Toque nos dias que você já alugou ou vai usar. Eles ficam vermelhos e ninguém consegue reservar. Toque de novo para liberar.</p>
    <button type="button" aria-pressed={none} onClick={() => { if (!none) onDates([]); onNone(!none) }} className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2 mb-4 rounded-xl border-2 text-sm font-semibold ${none ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-gray-200 text-gray-600'}`}>{none && <GreenCheck/>}Não tenho nenhum</button>
    <div className="flex items-center justify-between gap-2 mb-3">
      <button type="button" disabled={firstMonth} onClick={() => move(-1)} aria-label="Mês anterior" className="w-11 h-11 inline-flex items-center justify-center rounded-xl border border-gray-200 disabled:opacity-30"><ChevronLeft size={19}/></button>
      <p aria-live="polite" className="font-bold text-gray-900">{MONTHS[cursor.getMonth()]} de {cursor.getFullYear()}</p>
      <button type="button" onClick={() => move(1)} aria-label="Próximo mês" className="w-11 h-11 inline-flex items-center justify-center rounded-xl border border-gray-200"><ChevronRight size={19}/></button>
    </div>
    <div className="grid grid-cols-7 gap-1 mb-1" aria-hidden="true">{WEEKDAYS.map(day => <span key={day} className="text-center text-[11px] font-bold text-gray-400 py-1">{day}</span>)}</div>
    <div className="grid grid-cols-7 gap-1">{monthCells(cursor).map((date, index) => {
      if (!date) return <span key={`vazio-${index}`}/>
      const key = toKey(date)
      const closed = key < today || !availableDays.map(Number).includes(date.getDay())
      const occupied = selected.has(key)
      return <button key={key} type="button" disabled={closed} aria-pressed={occupied} onClick={() => toggle(key)}
        aria-label={`${date.getDate()} de ${MONTHS[date.getMonth()].toLowerCase()}, ${closed ? 'não disponível' : occupied ? 'ocupado' : 'livre'}`}
        className={`min-h-11 rounded-xl border text-sm font-bold ${closed ? 'border-transparent bg-gray-50 text-gray-300' : occupied ? 'border-rose-500 bg-rose-500 text-white' : 'border-gray-200 bg-white text-gray-700'}`}>{date.getDate()}</button>
    })}</div>
    {selected.size > 0 && <p role="status" className="text-sm font-semibold text-rose-700 mt-3">{selected.size === 1 ? '1 dia ocupado marcado' : `${selected.size} dias ocupados marcados`}</p>}
    <p className="text-xs text-gray-500 mt-3">Depois, você pode mudar esses dias no calendário do seu painel.</p>
  </div>
}
