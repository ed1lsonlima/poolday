import { useState } from 'react'
import { guestTotal, hostPayout, suggestedDailyPrice } from '../../lib/hostPricing'

const money = value => Number(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// Valor redondo sem os centavos: R$ 538 em vez de R$ 538,00.
const short = value => (Number.isInteger(Number(value)) ? Number(value).toLocaleString('pt-BR') : money(value))

function Linha({ rotulo, valor, destaque = false }) {
  return <div className={`flex justify-between items-baseline gap-3 ${destaque ? 'text-emerald-800' : 'text-gray-700'}`}>
    <span>{rotulo}</span><b className={`whitespace-nowrap ${destaque ? '' : 'text-gray-900'}`}>R$ {money(valor)}</b>
  </div>
}

export default function HostPriceField({ value, onChange }) {
  // Preço que a pessoa tinha digitado antes de aceitar a sugestão.
  const [original, setOriginal] = useState(null)
  const price = Number(value)
  const valid = Number.isFinite(price) && price >= 30
  const suggested = valid ? suggestedDailyPrice(price) : 0

  return <div className="space-y-3">
    <div>
      <label htmlFor="poolday-daily-price" className="text-sm font-semibold text-gray-700 mb-1.5 block">Valor anunciado por diária *</label>
      <div className="relative">
        <span className="absolute left-3 top-3 text-gray-400">R$</span>
        <input id="poolday-daily-price" className="input-field pl-10" type="number" min="30" step="0.01" inputMode="decimal" placeholder="Ex.: 500" value={value}
          onChange={event => { setOriginal(null); onChange(event.target.value) }} required />
      </div>
    </div>
    {valid && <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-4 text-sm space-y-2">
      <p className="font-semibold text-gray-900">Você recebe por diária</p>
      <Linha rotulo="3 primeiras reservas" valor={price} destaque />
      <Linha rotulo="Depois, com taxa de 7%" valor={hostPayout(price)} />
      {original == null ? <div className="rounded-xl bg-white border border-emerald-200 p-3">
        <p className="text-gray-700">Quer continuar recebendo <b className="whitespace-nowrap">R$ {short(price)}</b>? É só anunciar por <b className="whitespace-nowrap">R$ {short(suggested)}</b>.</p>
        <button type="button" className="mt-1 py-2 text-sm font-semibold text-primary-700 underline" onClick={() => { setOriginal(String(value)); onChange(String(suggested)) }}>Usar R$ {short(suggested)}</button>
      </div> : <div className="rounded-xl bg-white border border-emerald-200 p-3">
        <p className="text-emerald-800">Pronto! A taxa já está incluída no seu preço.</p>
        <button type="button" className="mt-1 py-2 text-sm font-semibold text-gray-600 underline" onClick={() => { onChange(original); setOriginal(null) }}>Voltar para R$ {short(original)}</button>
      </div>}
      <div className="border-t border-emerald-200 pt-2"><Linha rotulo="O cliente paga (com taxa de 8%)" valor={guestTotal(price)} /></div>
      <p className="text-xs text-gray-500">A tarifa do Mercado Pago é descontada à parte do que você recebe.</p>
    </div>}
  </div>
}
