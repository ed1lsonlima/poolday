import { useEffect, useRef, useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import CidadeBusca from './CidadeBusca'
import { UF_NOMES } from '../../lib/cidades'

export const STATES = Object.keys(UF_NOMES)

const textoDe = value => (value?.city ? `${value.city}${value.state ? `, ${UF_NOMES[value.state] || value.state}` : ''}` : '')

// Cidade padronizada pelo IBGE: a pessoa digita e escolhe uma sugestão (ou o site escolhe sozinho
// quando o texto claramente é uma cidade). Entrega { state, city, municipality_code } como antes.
export default function CityField({ value, onChange, required = false, label = 'Localização', description = 'Usada em relatórios regionais agregados. Não coletamos sua localização exata.' }) {
  const [texto, setTexto] = useState(() => textoDe(value))
  const [editando, setEditando] = useState(false)
  const guarda = useRef(null)
  useEffect(() => { guarda.current?.setCustomValidity(value?.city ? '' : 'Escolha a cidade na lista.') })

  useEffect(() => {
    if (!editando && value?.city) setTexto(textoDe(value))
  }, [value?.city, value?.state]) // eslint-disable-line react-hooks/exhaustive-deps

  function digitar(novo) {
    setEditando(true)
    setTexto(novo)
    if (value?.city || value?.municipality_code) onChange({ state: null, city: '', municipality_code: null })
  }

  function escolher(c) {
    setEditando(false)
    setTexto(`${c.nome}, ${UF_NOMES[c.uf]}`)
    onChange({ state: c.uf, city: c.nome, municipality_code: c.id })
  }

  const pendente = texto.trim() && !value?.city
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-gray-500 uppercase">{label} {required ? '*' : '(opcional)'}</p>
      <div className="relative">
        <CidadeBusca
          texto={texto}
          onTexto={digitar}
          onEscolher={escolher}
          required={required}
          ariaLabel={label}
          placeholder="Comece a digitar a cidade. Ex.: Maceió"
        />
        {/* Garante que o formulário não seja enviado sem uma cidade escolhida */}
        {required && <input ref={guarda} tabIndex={-1} aria-hidden="true" required value={value?.city || ''} onChange={() => {}}
          className="absolute left-4 bottom-0 w-px h-px opacity-0 pointer-events-none" />}
      </div>
      {value?.city ? (
        <p className="flex items-center gap-1.5 text-xs text-emerald-700"><CheckCircle2 size={14} /> {value.city}, {UF_NOMES[value.state] || value.state}, Brasil</p>
      ) : pendente ? (
        <p className="text-xs text-amber-700">Toque em uma das cidades sugeridas.</p>
      ) : null}
      {description && <p className="text-xs text-gray-400">{description}</p>}
    </div>
  )
}
