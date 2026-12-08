import { useEffect, useId, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import { carregarCidades, buscarCidades, melhorCidade, UF_NOMES } from '../../lib/cidades'

// Campo de cidade que completa enquanto a pessoa digita (como no Airbnb).
// Mostra "Maceió — Alagoas, Brasil". A pessoa pode clicar numa sugestão ou seguir digitando;
// ao sair do campo, se o texto claramente é uma cidade, ela é escolhida sozinha.
export default function CidadeBusca({
  texto, onTexto, onEscolher, placeholder = 'Digite a cidade', id, className = '', inputClassName = 'input-field',
  autoEscolherAoSair = true, ariaLabel = 'Cidade', onEnter, required = false,
}) {
  const [cidades, setCidades] = useState(null)
  const [aberto, setAberto] = useState(false)
  const [ativo, setAtivo] = useState(0)
  const listaId = useId()
  const caixa = useRef(null)
  const sugestoes = cidades && texto?.trim() ? buscarCidades(cidades, texto) : []

  function carregar() { if (!cidades) carregarCidades().then(setCidades).catch(() => {}) }
  useEffect(() => { if (texto) carregar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function escolher(c) {
    onTexto?.(c.nome)
    onEscolher?.(c)
    setAberto(false)
  }

  function sair() {
    setTimeout(() => {
      if (caixa.current?.contains(document.activeElement)) return
      setAberto(false)
      if (autoEscolherAoSair && cidades && texto?.trim()) {
        const c = melhorCidade(cidades, texto)
        if (c) escolher(c)
      }
    }, 120)
  }

  function tecla(e) {
    if (e.key === 'ArrowDown' && sugestoes.length) { e.preventDefault(); setAberto(true); setAtivo(i => (i + 1) % sugestoes.length) }
    else if (e.key === 'ArrowUp' && sugestoes.length) { e.preventDefault(); setAtivo(i => (i - 1 + sugestoes.length) % sugestoes.length) }
    else if (e.key === 'Escape') setAberto(false)
    else if (e.key === 'Enter') {
      if (aberto && sugestoes[ativo]) { e.preventDefault(); escolher(sugestoes[ativo]); onEnter?.(sugestoes[ativo]); return }
      const c = cidades && texto?.trim() ? melhorCidade(cidades, texto) : null
      if (c) escolher(c)
      onEnter?.(c)
    }
  }

  const mostrar = aberto && sugestoes.length > 0
  return (
    <div ref={caixa} className={`relative ${className}`} onBlur={sair}>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={mostrar}
        aria-controls={listaId}
        aria-autocomplete="list"
        aria-activedescendant={mostrar ? `${listaId}-${ativo}` : undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        name="poolday-cidade"
        required={required}
        className={inputClassName}
        placeholder={placeholder}
        value={texto || ''}
        onFocus={() => { carregar(); setAberto(true) }}
        onChange={e => { onTexto?.(e.target.value); setAtivo(0); setAberto(true); carregar() }}
        onKeyDown={tecla}
      />
      {mostrar && (
        <ul id={listaId} role="listbox" className="absolute z-30 left-0 right-0 mt-1.5 bg-white rounded-2xl border border-gray-100 shadow-xl py-1.5 max-h-80 overflow-y-auto text-left">
          {sugestoes.map((c, i) => (
            <li key={c.id} id={`${listaId}-${i}`} role="option" aria-selected={i === ativo}>
              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => escolher(c)}
                onMouseEnter={() => setAtivo(i)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${i === ativo ? 'bg-primary-50' : 'hover:bg-gray-50'}`}
              >
                <span className="w-9 h-9 rounded-xl bg-gray-100 text-gray-500 flex items-center justify-center shrink-0"><MapPin size={17} /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-gray-800 truncate">{c.nome}</span>
                  <span className="block text-xs text-gray-500 truncate">{UF_NOMES[c.uf]}, Brasil</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
