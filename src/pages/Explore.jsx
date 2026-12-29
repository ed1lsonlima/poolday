import { useState, useEffect, useRef } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useClientesAbertos } from '../lib/clientesAbertos'
import ListaEspera from '../components/common/ListaEspera'
import CidadeBusca from '../components/common/CidadeBusca'
import { carregarCidades, melhorCidade } from '../lib/cidades'
import { guestTotal } from '../lib/hostPricing'
import PropertyCard from '../components/common/PropertyCard'
import { PAGINAS } from '../lib/paginas'
import DatePicker from '../components/common/DatePicker'
import { normalizeBookingDate } from '../components/common/BookingCalendar'
import { Search, SlidersHorizontal, X, Waves } from 'lucide-react'

const types = [
  { id: '', label: 'Todos os espaços', icon: '🌐' },
  { id: 'pool', label: 'Piscina', icon: '🏊' },
  { id: 'chacara', label: 'Chácara', icon: '🌿' },
]

function effectivePrice(p) {
  return guestTotal(p.price_per_day || p.price_per_hour || 0) // o mesmo preço final mostrado no card
}

function PropertyCardSkeleton() {
  return (
    <div>
      <div className="skeleton aspect-[4/3] rounded-2xl mb-3" />
      <div className="skeleton h-4 w-3/4 rounded-md mb-2" />
      <div className="skeleton h-3 w-1/2 rounded-md mb-2" />
      <div className="skeleton h-4 w-1/3 rounded-md" />
    </div>
  )
}

export default function Explore() {
  const clientesAbertos = useClientesAbertos()
  const { isAdmin } = useAuth()
  const [params, setParams] = useSearchParams()
  const [properties, setProperties] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [showFilters, setShowFilters] = useState(false)

  const [filters, setFilters] = useState({
    cidade: params.get('cidade') || '',
    uf: params.get('uf') || '',
    tipo: params.get('tipo') || '',
    date: normalizeBookingDate(params.get('data')),
    maxPrice: params.get('maxPrice') || '',
  })

  // Guarda contra corrida: se o usuário troca o filtro rápido, a resposta
  // antiga pode chegar depois da nova e sobrescrever o resultado certo.
  const requestId = useRef(0)

  // Mantém os campos em sincronia quando a URL muda por fora
  // (voltar/avançar no navegador, link vindo da Home).
  useEffect(() => {
    const date = normalizeBookingDate(params.get('data'))
    if (params.has('data') && params.get('data') !== date) {
      const cleaned = new URLSearchParams(params)
      cleaned.delete('data')
      setParams(cleaned, { replace: true })
    }
    setFilters({
      cidade: params.get('cidade') || '',
      uf: params.get('uf') || '',
      tipo: params.get('tipo') || '',
      date,
      maxPrice: params.get('maxPrice') || '',
    })
  }, [params])

  useEffect(() => {
    const id = ++requestId.current
    setLoading(true)
    setLoadError(false)

    async function fetchProperties() {
      let query = supabase.from('property_listings').select('*').in('type', ['pool', 'chacara'])

      const cidade = params.get('cidade')
      const tipo = params.get('tipo')
      const date = normalizeBookingDate(params.get('data'))

      // Entende acento, maiúscula e erro de digitação: troca o texto pela cidade certa do IBGE.
      const uf = params.get('uf')
      if (cidade) {
        const certa = uf ? { nome: cidade, uf } : melhorCidade(await carregarCidades().catch(() => []), cidade)
        if (certa) {
          query = query.ilike('city', certa.nome.replace(/[%_]/g, ''))
          if (uf) query = query.eq('state', uf)
        } else query = query.ilike('city', `%${cidade.replace(/[%_]/g, '')}%`)
      }
      if (tipo) query = query.eq('type', tipo)

      const [propertiesResult, availabilityResult] = await Promise.all([
        query.order('created_at', { ascending: false }),
        date
          ? supabase.rpc('get_available_property_ids', { p_date: date })
          : Promise.resolve({ data: null, error: null }),
      ])

      if (id !== requestId.current) return // resposta velha, descarta

      if (propertiesResult.error || availabilityResult.error) {
        console.error('Não foi possível carregar os espaços', propertiesResult.error || availabilityResult.error)
        setProperties([])
        setLoadError(true)
        setLoading(false)
        return
      }

      let rows = propertiesResult.data || []
      if (date) {
        const availableIds = new Set((availabilityResult.data || []).map(item => item.property_id))
        rows = rows.filter(property => availableIds.has(property.id))
      }

      // Preço filtrado aqui e não no banco: a regra depende de qual dos dois
      // campos vale para cada espaço, e o volume atual não justifica SQL.
      const max = Number(params.get('maxPrice'))
      if (max > 0) rows = rows.filter(property => effectivePrice(property) <= max)

      setProperties(rows)
      setLoading(false)
    }

    fetchProperties()
  }, [params])

  useEffect(() => {
    const cidade = params.get('cidade')
    document.title = cidade
      ? `Espaços em ${cidade} — PoolDay`
      : PAGINAS['/explorar'].titulo
  }, [params])

  function pushFilters(next) {
    const p = new URLSearchParams()
    if (next.cidade?.trim()) p.set('cidade', next.cidade.trim())
    if (next.cidade?.trim() && next.uf) p.set('uf', next.uf)
    if (next.tipo) p.set('tipo', next.tipo)
    const date = normalizeBookingDate(next.date)
    if (date) p.set('data', date)
    if (next.maxPrice) p.set('maxPrice', next.maxPrice)
    setParams(p)
  }

  function applyFilters(e) {
    e.preventDefault()
    pushFilters(filters)
    setShowFilters(false)
  }

  function clearFilters() {
    setFilters({ cidade: '', uf: '', tipo: '', date: '', maxPrice: '' })
    setParams(new URLSearchParams())
    setShowFilters(false)
  }

  const hasFilters = params.toString() !== ''
  const count = properties.length

  if (clientesAbertos === false && !isAdmin) return (
    <div className="min-h-[70vh] bg-gray-50 px-4 py-12"><div className="max-w-2xl mx-auto"><ListaEspera/></div></div>
  )

  return (
    <div className="min-h-screen bg-gray-50">
      <h1 className="sr-only">Piscinas e chácaras para alugar por diária</h1>
      {/* Barra de busca */}
      <div className="bg-white border-b border-gray-100 sticky top-16 z-40 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-3 flex gap-2">
          <div className="flex-1 flex items-center gap-2 bg-gray-50 rounded-xl px-4 py-2.5 border border-gray-200 focus-within:border-primary-400 focus-within:bg-white transition-colors">
            <Search size={18} className="text-gray-400 shrink-0" />
            <CidadeBusca
              className="flex-1 min-w-0"
              ariaLabel="Buscar por cidade"
              inputClassName="w-full bg-transparent outline-none text-sm text-gray-700 placeholder:text-gray-400"
              placeholder="Buscar por cidade..."
              texto={filters.cidade}
              onTexto={texto => setFilters(f => ({ ...f, cidade: texto, uf: '' }))}
              onEscolher={c => { const next = { ...filters, cidade: c.nome, uf: c.uf }; setFilters(next); pushFilters(next) }}
              onEnter={c => { if (!c) pushFilters(filters) }}
              autoEscolherAoSair={false}
            />
            {filters.cidade && (
              <button
                type="button"
                onClick={() => { const next = { ...filters, cidade: '', uf: '' }; setFilters(next); pushFilters(next) }}
                aria-label="Limpar cidade"
                className="text-gray-300 hover:text-gray-500 transition-colors shrink-0"
              >
                <X size={15} />
              </button>
            )}
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            aria-expanded={showFilters}
            className={`relative flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 font-medium text-sm transition-all active:scale-[0.97] ${showFilters ? 'border-primary-500 bg-primary-50 text-primary-600' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
          >
            <SlidersHorizontal size={18} />
            <span className="hidden sm:inline">Filtros</span>
            {(filters.date || filters.maxPrice) && (
              <span className="absolute -top-1.5 -right-1.5 w-2.5 h-2.5 bg-primary-500 rounded-full ring-2 ring-white" />
            )}
          </button>
        </div>

        {/* Tipos */}
        <div className="max-w-6xl mx-auto px-4 pb-3 flex gap-2 overflow-x-auto scrollbar-hide">
          {types.map(t => {
            const active = params.get('tipo') === t.id || (!t.id && !params.get('tipo'))
            return (
              <button
                key={t.id}
                onClick={() => pushFilters({ ...filters, tipo: t.id })}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap border-2 transition-all active:scale-[0.97] ${active ? 'border-primary-500 bg-primary-50 text-primary-600' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
              >
                <span>{t.icon}</span> {t.label}
              </button>
            )
          })}
        </div>

        {/* Painel de filtros */}
        <div className={`accordion-body ${showFilters ? 'is-open' : ''} border-t border-gray-100`}>
          <div>
            <form onSubmit={applyFilters} className="max-w-6xl mx-auto px-4 py-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase mb-1 block">Data</p>
                <DatePicker value={filters.date} onChange={date => setFilters({ ...filters, date })} />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500 uppercase mb-1 block">Preço máx. (R$)</label>
                <input
                  type="number" min="0" inputMode="numeric"
                  className="input-field text-sm"
                  placeholder="Ex: 500"
                  value={filters.maxPrice}
                  onChange={e => setFilters({ ...filters, maxPrice: e.target.value })}
                />
              </div>
              <div className="flex items-end gap-2">
                <button type="submit" className="btn-primary py-2.5 flex-1 text-sm">Ver resultados</button>
                {hasFilters && (
                  <button
                    type="button" onClick={clearFilters}
                    aria-label="Limpar filtros"
                    className="p-2.5 rounded-xl border border-gray-200 hover:bg-gray-50 transition-colors shrink-0"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6">
        {hasFilters && (
          <div className="flex items-center justify-between gap-3 mb-4">
            <p className="text-gray-600 text-sm">
              {loading ? 'Buscando...' : count === 1 ? '1 espaço encontrado' : `${count} espaços encontrados`}
            </p>
            <button onClick={clearFilters} className="text-primary-500 text-sm font-medium hover:underline flex items-center gap-1 shrink-0">
              <X size={14} />Limpar filtros
            </button>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {[...Array(8)].map((_, i) => <PropertyCardSkeleton key={i} />)}
          </div>
        ) : loadError ? (
          <div role="alert" className="text-center py-16"><h2 className="font-bold text-xl">Não conseguimos carregar os espaços</h2><p className="text-gray-500 mt-2">Confira sua conexão e tente novamente.</p><button onClick={() => setParams(new URLSearchParams(params))} className="btn-primary mt-4">Tentar novamente</button></div>
        ) : count === 0 ? (
          /* Antes isso era um beco sem saída. Agora sempre sobra um caminho:
             afrouxar o filtro, ou virar anfitrião na cidade que ele buscou. */
          <div className="max-w-md mx-auto text-center py-16">
            <div className="w-16 h-16 bg-primary-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Waves size={30} className="text-primary-400" />
            </div>
            <h3 className="text-xl font-bold text-gray-700 mb-2">Nenhum espaço encontrado</h3>
            <p className="text-gray-500 text-sm leading-relaxed">
              {params.get('cidade')
                ? `Ainda não temos espaços disponíveis em ${params.get('cidade')} com esses filtros.`
                : 'Estamos preparando os primeiros espaços. Se você tem uma piscina ou área de lazer, anuncie gratuitamente e apareça primeiro.'}
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
              {hasFilters && (
                <button onClick={clearFilters} className="btn-secondary text-sm py-2.5">
                  Ver todos os espaços
                </button>
              )}
              <Link to="/cadastro?role=host" className="btn-primary text-sm py-2.5 inline-flex items-center justify-center">
                Tenho um espaço para alugar
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {properties.map(p => <PropertyCard key={p.id} property={p} />)}
          </div>
        )}
      </div>
    </div>
  )
}
