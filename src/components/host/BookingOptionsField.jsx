import { CalendarRange } from 'lucide-react'
import { MAX_DAYS_OPTIONS, longestWeekRun, stayText } from '../../lib/bookingPeriod'

const choice = active => `min-h-11 px-3 py-2 rounded-xl border-2 text-sm font-semibold ${active ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`

// O anfitrião escolhe se aceita mais de um dia e se o cliente pode dormir no espaço.
export default function BookingOptionsField({ form, onChange, availableDays }) {
  const days = Number(form.max_booking_days) || 1
  const several = days > 1
  const run = longestWeekRun(availableDays)
  return <div>
    <div className="flex items-center gap-2 mb-1"><CalendarRange size={19} className="text-primary-500"/><h2 className="font-bold text-gray-800">Aceita reserva de mais de um dia?</h2></div>
    <p className="text-xs text-gray-500 mb-3">O cliente escolhe dias seguidos e paga uma diária por dia.</p>
    <div className="grid grid-cols-2 gap-2">
      <button type="button" aria-pressed={!several} onClick={() => onChange({ max_booking_days: 1, allows_overnight: false })} className={choice(!several)}>Não, só 1 dia</button>
      <button type="button" aria-pressed={several} onClick={() => { if (!several) onChange({ max_booking_days: 2, allows_overnight: false }) }} className={choice(several)}>Sim, aceito</button>
    </div>
    {several && <div className="mt-5 space-y-5">
      <div>
        <label htmlFor="max-booking-days" className="text-sm font-semibold text-gray-700 mb-1.5 block">Até quantos dias seguidos?</label>
        <select id="max-booking-days" value={days} onChange={event => onChange({ max_booking_days: Number(event.target.value), allows_overnight: form.allows_overnight === true })} className="input-field w-auto py-2">{MAX_DAYS_OPTIONS.map(option => <option key={option} value={option}>{option} dias</option>)}</select>
        {run < days && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 mt-2">{run < 2 ? 'Com os dias da semana que você abre, não há 2 dias seguidos. Abra mais dias para receber reservas maiores.' : `Com os dias da semana que você abre, o cliente consegue no máximo ${run} dias seguidos.`}</p>}
      </div>
      <div>
        <p className="text-sm font-semibold text-gray-700 mb-1.5">O cliente pode dormir no espaço?</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={!form.allows_overnight} onClick={() => onChange({ max_booking_days: days, allows_overnight: false })} className={choice(!form.allows_overnight)}>Não, sai à noite</button>
          <button type="button" aria-pressed={form.allows_overnight === true} onClick={() => onChange({ max_booking_days: days, allows_overnight: true })} className={choice(form.allows_overnight === true)}>Sim, pode dormir</button>
        </div>
        <p className="text-xs text-gray-600 bg-gray-50 rounded-xl p-3 mt-2"><b>O cliente vai ler:</b> {stayText({ start: form.hora_inicio, end: form.hora_fim, days, overnight: form.allows_overnight === true })}</p>
      </div>
    </div>}
  </div>
}
