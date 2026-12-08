import { useState, useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  Search, MapPin, Shield, Star, ChevronRight,
  CreditCard, CheckCircle, DollarSign, Users,
  Calendar, ChevronDown, FileText, Gift, Link2, Send, BadgeCheck
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useClientesAbertos } from '../lib/clientesAbertos'
import ListaEspera from '../components/common/ListaEspera'
import CidadeBusca from '../components/common/CidadeBusca'
import { carregarCidades, melhorCidade } from '../lib/cidades'
import PropertyCard from '../components/common/PropertyCard'
import DatePicker from '../components/common/DatePicker'
import { withReviewAuthors } from '../lib/publicProfiles'

// Fotos: as da pasta /espacos foram escolhidas pelo dono; as "photo-..." vêm do Unsplash (gratuitas).
const foto = (id, w = 900) => id.startsWith('/') ? id : `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`

/* ── Bolhas do topo ──────────────────────────────────────────
   Posições "aleatórias" fixas (mesmo resultado a cada carregamento).
   Duas camadas: bolhas que sobem e bolhas que vagam pelo fundo. */
function sorteio(seed) {
  let s = seed
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280 }
}
const RISING_BUBBLES = (() => {
  const r = sorteio(7)
  return Array.from({ length: 18 }, (_, i) => ({
    size: Math.round(10 + r() * 46),
    left: `${(i * 100 / 18 + r() * 4).toFixed(1)}%`,
    duration: Math.round(11 + r() * 13),
    delay: -Math.round(r() * 24),
    opacity: +(0.35 + r() * 0.3).toFixed(2),
    drift: `${Math.round(r() * 40 - 20)}px`,
  }))
})()
const FLOATING_BUBBLES = (() => {
  const r = sorteio(42)
  return Array.from({ length: 34 }, () => ({
    size: Math.round(6 + r() * 34),
    top: `${Math.round(r() * 92)}%`,
    left: `${Math.round(r() * 96)}%`,
    duration: Math.round(12 + r() * 16),
    delay: -Math.round(r() * 20),
    opacity: +(0.12 + r() * 0.16).toFixed(2),
  }))
})()

/* Cada bolha espalhada ganha um caminho próprio, sorteado a cada visita:
   a soma de ondas com velocidades diferentes nunca se repete, então ela
   vaga de verdade, sem rumo, em vez de repetir o mesmo desenho. */
function caminhoAleatorio() {
  const r = Math.random
  const onda = (amp) => ({ amp: amp * (0.5 + r() * 0.5), vel: 0.08 + r() * 0.22, fase: r() * Math.PI * 2 })
  const alcance = 25 + r() * 45
  return {
    x: [onda(alcance), onda(alcance * 0.5), onda(alcance * 0.25)],
    y: [onda(alcance), onda(alcance * 0.5), onda(alcance * 0.25)],
  }
}
const somaOndas = (ondas, t) => ondas.reduce((total, o) => total + o.amp * Math.sin(o.vel * t + o.fase), 0)

function useBolhasVagando(caixaRef) {
  useEffect(() => {
    const caixa = caixaRef.current
    if (!caixa) return undefined
    const bolhas = [...caixa.querySelectorAll('.bubble-float')]
    const caminhos = bolhas.map(caminhoAleatorio)
    // Quem pediu menos movimento no aparelho ainda vê as bolhas vagando, só que bem devagar.
    const calmo = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const ritmo = calmo ? 0.35 : 1
    let visivel = true
    let quadro = 0
    const inicio = performance.now()
    const mover = (agora) => {
      const t = ((agora - inicio) / 1000) * ritmo
      bolhas.forEach((el, i) => {
        const c = caminhos[i]
        el.style.transform = `translate3d(${somaOndas(c.x, t).toFixed(1)}px, ${somaOndas(c.y, t).toFixed(1)}px, 0)`
      })
      quadro = visivel ? requestAnimationFrame(mover) : 0
    }
    // Só anima enquanto o topo aparece na tela.
    const olho = new IntersectionObserver(([e]) => {
      visivel = e.isIntersecting
      if (visivel && !quadro) quadro = requestAnimationFrame(mover)
    })
    olho.observe(caixa)
    quadro = requestAnimationFrame(mover)
    return () => { olho.disconnect(); cancelAnimationFrame(quadro) }
  }, [caixaRef])
}

function HeroBubbles() {
  const caixaRef = useRef(null)
  useBolhasVagando(caixaRef)
  return (
    <div className="hero-bubbles" aria-hidden="true" ref={caixaRef}>
      {FLOATING_BUBBLES.map((b, i) => (
        <span
          key={`f${i}`}
          className="bubble-float"
          style={{
            width: b.size, height: b.size, top: b.top, left: b.left,
            animationDuration: `${Math.round(b.duration * 0.66)}s`,
            animationDelay: `${b.delay * 0.5}s`,
            '--bubble-opacity': b.opacity,
          }}
        />
      ))}
      {RISING_BUBBLES.map((b, i) => (
        <span
          key={`r${i}`}
          className="bubble"
          style={{
            width: b.size, height: b.size, left: b.left,
            animationDuration: `${b.duration}s`, animationDelay: `${b.delay}s`,
            '--bubble-opacity': b.opacity, '--bubble-drift': b.drift,
          }}
        />
      ))}
    </div>
  )
}

/* Onda de água no pé do topo, emendando com o fundo branco */
function HeroOnda() {
  const onda = 'M0 40 C 150 10 350 70 600 40 C 850 10 1050 70 1200 40 L 1200 80 L 0 80 Z'
  return (
    <div className="hero-onda" aria-hidden="true">
      <svg viewBox="0 0 1200 80" preserveAspectRatio="none" className="hero-onda-tras"><path d={onda} /></svg>
      <svg viewBox="0 0 1200 80" preserveAspectRatio="none" className="hero-onda-frente"><path d={onda} /></svg>
    </div>
  )
}

const CATEGORIES = [
  { id: 'pool',    label: 'Piscina', desc: 'Day use com a turma', img: '/espacos/piscina-cascata.jpg' },
  { id: 'chacara', label: 'Chácara', desc: 'Espaço, verde e churrasco', img: '/espacos/chacara-parquinho.jpg' },
]

// Exemplos ilustrativos: aparecem só enquanto não há nenhum espaço real aprovado.
// Cada foto leva a etiqueta "Foto ilustrativa" e não leva para reserva.
const EXEMPLOS = [
  { nome: 'Chácara com quiosques e piscina', bairro: 'Ipioca', pessoas: 40, img: '/espacos/chacara-quiosques.jpg' },
  { nome: 'Piscina com guarda-sol', bairro: 'Jatiúca', pessoas: 15, img: '/espacos/piscina-guarda-sol.jpg' },
  { nome: 'Casa de campo com piscina', bairro: 'Garça Torta', pessoas: 30, img: '/espacos/casa-de-campo.jpg' },
  { nome: 'Chácara com parquinho', bairro: 'Riacho Doce', pessoas: 35, img: '/espacos/chacara-parquinho.jpg' },
  { nome: 'Piscina com cascata e vista', bairro: 'Serraria', pessoas: 10, img: '/espacos/piscina-cascata.jpg' },
  { nome: 'Piscina no meio do verde', bairro: 'Pescaria', pessoas: 20, img: 'photo-1623452748314-b8ed29aa4e92' },
]

const VANTAGENS = [
  { icon: CreditCard, title: 'Pagamento seguro', desc: 'Você paga pelo Mercado Pago, com Pix ou cartão.' },
  { icon: Shield, title: 'Data garantida', desc: 'A data fica travada assim que o pagamento é confirmado.' },
  { icon: FileText, title: 'Tudo claro antes de pagar', desc: 'Você vê o valor total, as regras e o que está incluído.' },
]

const FAQS = [
  { q: 'Como funciona a reserva?', a: 'Busque o espaço ideal, escolha a data e pague a diária pelo site. A data fica garantida assim que o pagamento é confirmado.' },
  { q: 'O que está incluído na reserva?', a: 'Cada anfitrião define o que está incluído. Veja as comodidades e as regras na página do espaço antes de reservar.' },
  { q: 'Quantas pessoas posso levar?', a: 'Cada espaço tem uma capacidade máxima definida pelo anfitrião, informada na página do espaço.' },
  { q: 'E se chover?', a: 'A reserva continua valendo. Veja na página do espaço se ele tem área coberta e confira a previsão do tempo antes de reservar.' },
  { q: 'Posso cancelar e receber o dinheiro de volta?', a: 'Não. Reservas pagas não têm cancelamento nem reembolso. Por isso, confira a data e as regras antes de pagar.' },
]

const SPACE_TYPES = [
  { id: '',           label: 'Todos os espaços',     emoji: '🌐' },
  { id: 'pool',       label: 'Piscina',              emoji: '🏊' },
  { id: 'chacara',    label: 'Chácara',              emoji: '🌿' },
]

/* Revela o bloco quando ele entra na tela. Observa uma vez e desliga —
   sem listener de scroll, sem custo depois que apareceu. */
function Reveal({ children, delay = 0, className = '' }) {
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) { setVisible(true); io.disconnect() }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      className={`reveal ${visible ? 'is-visible' : ''} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  )
}

function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`border rounded-2xl overflow-hidden transition-colors duration-200 ${open ? 'border-primary-200 bg-primary-50/30' : 'border-gray-200 bg-white'}`}>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="w-full flex items-center justify-between px-5 py-4 text-left font-semibold text-gray-800 hover:bg-gray-50/70 transition-colors"
      >
        <span>{q}</span>
        <ChevronDown size={18} className={`text-gray-400 transition-transform duration-300 shrink-0 ml-3 ${open ? 'rotate-180 text-primary-500' : ''}`} />
      </button>
      <div className={`accordion-body ${open ? 'is-open' : ''}`}>
        <div>
          <div className="px-5 pb-4 text-gray-500 text-sm leading-relaxed border-t border-gray-100 pt-3">{a}</div>
        </div>
      </div>
    </div>
  )
}

function PropertyCardSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
      <div className="skeleton h-40 w-full" />
      <div className="p-4 space-y-2.5">
        <div className="skeleton h-4 w-3/4 rounded-md" />
        <div className="skeleton h-3 w-1/2 rounded-md" />
        <div className="skeleton h-5 w-1/3 rounded-md mt-3" />
      </div>
    </div>
  )
}

function ExemploCard({ ex }) {
  return (
    <div className="min-w-0">
      <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-gray-100">
        <img src={foto(ex.img, 600)} alt={`Foto ilustrativa: ${ex.nome}`} loading="lazy" className="w-full h-full object-cover" />
        <span className="absolute bottom-2 left-2 bg-black/45 text-white text-[10px] font-medium px-2 py-0.5 rounded-full">Foto ilustrativa</span>
      </div>
      <p className="mt-2.5 font-semibold text-gray-800 text-sm truncate">{ex.nome}</p>
      <p className="text-gray-500 text-xs">{ex.bairro} · Maceió</p>
      <p className="text-gray-500 text-xs flex items-center gap-1 mt-0.5"><Users size={12} /> Até {ex.pessoas} pessoas</p>
    </div>
  )
}

function initialsOf(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map(p => p[0] || '').join('').toUpperCase() || '?'
}

export default function Home() {
  const clientesAbertos = useClientesAbertos()
  const [city, setCity]       = useState('')
  const [cidadeSel, setCidadeSel] = useState(null)
  const [date, setDate]       = useState('')
  const [typeIdx, setTypeIdx] = useState(0)
  const [typeOpen, setTypeOpen] = useState(false)
  const [featured, setFeatured] = useState([])
  const [loadingFeatured, setLoadingFeatured] = useState(true)
  const [reviews, setReviews] = useState([])
  const navigate = useNavigate()

  useEffect(() => {
    supabase.from('property_listings').select('*').in('type', ['pool', 'chacara'])
      .order('created_at', { ascending: false }).limit(4)
      .then(({ data }) => { setFeatured(data || []); setLoadingFeatured(false) })
  }, [])

  // Avaliações REAIS do banco. Se não houver nenhuma, a seção some.
  useEffect(() => {
    supabase
      .from('reviews')
      .select('id, rating, comment, created_at, reviewer_id, property_id')
      .not('comment', 'is', null)
      .neq('comment', '')
      .gte('rating', 4)
      .order('created_at', { ascending: false })
      .limit(6)
      .then(async ({ data, error }) => {
        if (error) { setReviews([]); return }
        const rows = data || []
        const propertyIds = [...new Set(rows.map(review => review.property_id).filter(Boolean))]
        const { data: listings } = propertyIds.length
          ? await supabase.from('property_listings').select('id,name,city').in('id', propertyIds)
          : { data: [] }
        const listingById = new Map((listings || []).map(listing => [listing.id, listing]))
        setReviews(await withReviewAuthors(rows.map(review => ({ ...review, property: listingById.get(review.property_id) }))))
      })
  }, [])

  // Fecha o dropdown com ESC
  useEffect(() => {
    if (!typeOpen) return
    const onKey = e => { if (e.key === 'Escape') setTypeOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [typeOpen])

  async function handleSearch(e) {
    e.preventDefault()
    const params = new URLSearchParams()
    // Usa a cidade escolhida na lista; se a pessoa só digitou, o site descobre qual cidade ela quis dizer.
    let escolhida = cidadeSel
    if (!escolhida && city.trim()) escolhida = melhorCidade(await carregarCidades().catch(() => []), city)
    if (escolhida) { params.set('cidade', escolhida.nome); params.set('uf', escolhida.uf) }
    else if (city.trim()) params.set('cidade', city.trim())
    if (SPACE_TYPES[typeIdx].id) params.set('tipo', SPACE_TYPES[typeIdx].id)
    if (date) params.set('data', date)
    navigate(`/explorar?${params.toString()}`)
  }

  const fechado = clientesAbertos === false

  return (
    <div className="min-h-screen bg-white">

      {/* Topo azul com bolhas e onda */}
      <section className="relative bg-gradient-to-br from-primary-600 via-primary-500 to-blue-400 pt-14 pb-24 px-4 overflow-hidden">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="hero-luz absolute -top-24 -right-16 w-96 h-96 bg-white/15 rounded-full blur-3xl" />
          <div className="hero-luz hero-luz-2 absolute -bottom-24 -left-20 w-80 h-80 bg-cyan-200/20 rounded-full blur-3xl" />
          <HeroBubbles />
        </div>
        <HeroOnda />

        <div className="relative max-w-xl mx-auto text-center">
          <h1 className="text-4xl font-extrabold text-white leading-tight mb-3 drop-shadow">
            Encontre a piscina perfeita<br/>para o seu dia
          </h1>
          <p className="text-white/90 text-base mb-8 drop-shadow">
            {fechado
              ? 'Piscinas e chácaras por diária, perto de você.'
              : 'Reserve por diária, com segurança e sem complicação.'}
          </p>

          {clientesAbertos === null ? (
            <div className="skeleton h-72 w-full rounded-3xl opacity-60" />
          ) : fechado ? (
            <div className="shadow-[0_20px_60px_-15px_rgba(11,63,114,0.6)] rounded-2xl">
              <ListaEspera />
            </div>
          ) : (
            <form onSubmit={handleSearch} className="bg-white/95 backdrop-blur rounded-3xl shadow-[0_20px_60px_-15px_rgba(11,63,114,0.6)] ring-1 ring-white/40 text-left">
              <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 rounded-t-3xl transition-colors focus-within:bg-primary-50/40">
                <div className="w-10 h-10 bg-gradient-to-br from-primary-50 to-primary-100 rounded-xl flex items-center justify-center shrink-0">
                  <MapPin size={18} className="text-primary-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <label htmlFor="home-city" className="text-xs font-bold text-gray-400 uppercase tracking-wide">Qual cidade?</label>
                  <CidadeBusca
                    id="home-city"
                    texto={city}
                    onTexto={texto => { setCity(texto); setCidadeSel(null) }}
                    onEscolher={setCidadeSel}
                    autoEscolherAoSair={false}
                    inputClassName="w-full text-base text-gray-800 outline-none mt-0.5 placeholder:text-gray-400 placeholder:font-normal bg-transparent"
                    placeholder="Digite a cidade"
                  />
                </div>
                <Search size={18} className="text-gray-300 shrink-0" />
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setTypeOpen(!typeOpen)}
                  aria-expanded={typeOpen}
                  aria-haspopup="listbox"
                  className="w-full flex items-center gap-3 px-5 py-4 border-b border-gray-100 hover:bg-primary-50/40 transition-colors"
                >
                  <div className="w-10 h-10 bg-gradient-to-br from-primary-50 to-primary-100 rounded-xl flex items-center justify-center shrink-0 text-lg">
                    {SPACE_TYPES[typeIdx].emoji}
                  </div>
                  <div className="flex-1 text-left min-w-0">
                    <p className="text-xs font-bold text-gray-400 uppercase tracking-wide">Tipo de espaço</p>
                    <p className="text-base text-gray-800 mt-0.5 font-medium">{SPACE_TYPES[typeIdx].label}</p>
                  </div>
                  <ChevronDown size={16} className={`text-gray-400 transition-transform duration-200 shrink-0 ${typeOpen ? 'rotate-180' : ''}`} />
                </button>
                {typeOpen && (
                  <div role="listbox" className="dropdown-panel relative z-10 bg-white border-y border-gray-100 px-3 py-3">
                    <p className="px-2 pb-2 text-xs font-bold text-gray-400 uppercase tracking-wide">Selecione o tipo de espaço</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {SPACE_TYPES.map((t, i) => (
                        <button
                          key={t.id}
                          type="button"
                          role="option"
                          aria-selected={typeIdx === i}
                          onClick={() => { setTypeIdx(i); setTypeOpen(false) }}
                          className={`w-full flex items-center gap-3 text-left px-3 py-3 rounded-xl text-sm transition-colors ${typeIdx === i ? 'bg-primary-50 text-primary-600 font-semibold ring-1 ring-primary-100' : 'text-gray-700 bg-gray-50 hover:bg-gray-100'}`}
                        >
                          <span className="text-lg">{t.emoji}</span>
                          <span className="flex-1">{t.label}</span>
                          {typeIdx === i && <CheckCircle size={15} className="text-primary-500 shrink-0" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="border-b border-gray-100 px-5 py-3">
                <p className="block text-xs font-bold text-gray-400 uppercase tracking-wide mb-1">Data</p>
                <DatePicker value={date} onChange={setDate} />
              </div>

              <div className="px-4 py-4 rounded-b-3xl">
                <button type="submit" className="btn-primary w-full flex items-center justify-center gap-2 py-3.5 shadow-lg shadow-primary-500/30 hover:shadow-primary-600/40 transition-shadow">
                  <Search size={18} />
                  <span className="font-bold">Buscar</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {/* Vantagens: uma linha só, como resumo */}
      <section className="max-w-3xl mx-auto px-4 pt-10 pb-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {VANTAGENS.map(({ icon: Icon, title, desc }, i) => (
            <Reveal key={title} delay={i * 70}>
              <div className="flex sm:flex-col items-start gap-3">
                <span className="w-11 h-11 bg-primary-50 rounded-2xl flex items-center justify-center shrink-0">
                  <Icon size={22} className="text-primary-500" />
                </span>
                <div>
                  <h3 className="font-bold text-gray-800">{title}</h3>
                  <p className="text-gray-500 text-sm mt-0.5 leading-relaxed">{desc}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Categorias com foto */}
      <section className="max-w-3xl mx-auto px-4 py-10">
        <Reveal>
          <h2 className="text-2xl font-extrabold text-gray-800 mb-5">Explore por categoria</h2>
        </Reveal>
        <div className="grid grid-cols-2 gap-4">
          {CATEGORIES.map((cat, i) => (
            <Reveal key={cat.id} delay={i * 60}>
              <button
                onClick={() => navigate(`/explorar?tipo=${cat.id}`)}
                className="group relative w-full aspect-[4/3] rounded-3xl overflow-hidden text-left active:scale-[0.98] transition-transform"
              >
                <img src={foto(cat.img, 600)} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
                <span className="absolute left-4 bottom-3 right-4">
                  <span className="block text-white font-extrabold text-lg leading-tight">{cat.label}</span>
                  <span className="block text-white/85 text-xs">{cat.desc}</span>
                </span>
              </button>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Espaços: reais quando existirem; exemplos marcados enquanto não houver nenhum */}
      <section className="bg-gray-50 py-12 px-4">
        <div className="max-w-3xl mx-auto">
          {loadingFeatured ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <PropertyCardSkeleton />
              <PropertyCardSkeleton />
            </div>
          ) : featured.length === 0 ? (
            <>
              <Reveal>
                <h2 className="text-2xl font-extrabold text-gray-800">Piscinas e chácaras em Maceió</h2>
                <p className="text-gray-500 text-sm mt-1 mb-5">O tipo de espaço que você encontra no PoolDay.</p>
              </Reveal>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-6">
                {EXEMPLOS.map(ex => <ExemploCard key={ex.nome} ex={ex} />)}
              </div>
            </>
          ) : (
            <>
              <Reveal>
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h2 className="text-2xl font-extrabold text-gray-800">Espaços em destaque</h2>
                    <p className="text-gray-500 text-sm mt-0.5">Confira alguns dos espaços disponíveis</p>
                  </div>
                  <Link to="/explorar" className="text-primary-500 text-sm font-semibold hover:underline flex items-center gap-1 group">
                    Ver todos <ChevronRight size={16} className="transition-transform group-hover:translate-x-0.5"/>
                  </Link>
                </div>
              </Reveal>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {featured.map((p, i) => (
                  <Reveal key={p.id} delay={i * 70}>
                    <PropertyCard property={p} />
                  </Reveal>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Programa de indicação */}
      <section className="px-4 py-12">
        <Reveal>
          <div className="max-w-3xl mx-auto rounded-3xl bg-orange-50 border border-orange-100 p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <span className="w-12 h-12 rounded-2xl bg-orange-500 text-white flex items-center justify-center shrink-0"><Gift size={24} /></span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-orange-700">Programa de indicação</p>
                <h2 className="text-2xl font-extrabold text-gray-900 leading-tight mt-0.5">Indique um dono de piscina e ganhe R$ 30 no Pix</h2>
                <p className="text-gray-600 text-sm mt-1">Conhece alguém que tem piscina ou chácara? Mande seu link. Quando o espaço dele for aprovado no PoolDay, você recebe.</p>
              </div>
            </div>
            <ol className="grid sm:grid-cols-3 gap-3 mt-6">
              {[
                { icon: Link2, t: 'Pegue seu link', d: 'É grátis, só entrar na sua conta.' },
                { icon: Send, t: 'Mande pro dono', d: 'Ele cadastra o espaço pelo seu link.' },
                { icon: BadgeCheck, t: 'Receba R$ 30', d: 'Quando o espaço for aprovado.' },
              ].map(({ icon: Icon, t, d }, i) => (
                <li key={t} className="flex items-start gap-3 bg-white rounded-2xl p-4 border border-orange-100">
                  <span className="w-9 h-9 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0"><Icon size={18} /></span>
                  <span>
                    <span className="block font-bold text-gray-800 text-sm">{i + 1}. {t}</span>
                    <span className="block text-gray-500 text-xs mt-0.5">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
            <Link to="/indique" className="mt-6 inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-bold px-6 py-3 rounded-2xl transition-colors">
              Quero indicar <ChevronRight size={18} />
            </Link>
          </div>
        </Reveal>
      </section>
      <section className="relative overflow-hidden bg-gradient-to-br from-primary-600 to-blue-400 py-14 px-4">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-white/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative max-w-xl mx-auto text-white">
          <Reveal>
            <h2 className="text-3xl font-extrabold leading-tight mb-3">
              Tem uma piscina?<br/>Anuncie onde tem gente procurando.
            </h2>
            <p className="text-white/80 mb-8 text-base leading-relaxed">
              Cadastre seu espaço gratuitamente e receba 100% do valor nas suas 3 primeiras reservas. Você define o preço, os dias disponíveis e o horário de uso da diária.
            </p>
            <Link
              to="/cadastro?role=host"
              className="inline-flex items-center gap-2 bg-white text-primary-600 font-bold px-7 py-3.5 rounded-2xl hover:bg-gray-50 hover:gap-3 active:scale-[0.97] transition-all text-base shadow-lg group"
            >
              Anuncie grátis <ChevronRight size={20}/>
            </Link>
          </Reveal>

          <div className="mt-8 grid grid-cols-1 gap-3">
            {[
              { icon: <DollarSign size={22}/>, title: 'Seu anúncio, suas regras', desc: 'Você controla o preço, as datas e as regras do seu espaço.' },
              { icon: <Calendar size={22}/>, title: 'Você define o horário', desc: 'Informe o início e o fim da diária para o cliente.' },
              { icon: <Shield size={22}/>, title: 'Recebe direto na sua conta', desc: 'O pagamento cai na sua conta do Mercado Pago.' },
            ].map((item, i) => (
              <Reveal key={i} delay={i * 80}>
                <div className="flex items-center gap-4 bg-white/15 hover:bg-white/25 rounded-2xl px-4 py-3.5 transition-colors duration-200">
                  <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div>
                    <p className="font-bold text-white text-sm">{item.title}</p>
                    <p className="text-white/70 text-xs mt-0.5">{item.desc}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Avaliações REAIS — a seção só existe se houver avaliação no banco */}
      {reviews.length > 0 && (
        <section className="py-14 px-4">
          <div className="max-w-2xl mx-auto">
            <Reveal>
              <div className="text-center mb-8">
                <span className="inline-block bg-primary-50 text-primary-600 text-xs font-bold px-4 py-1.5 rounded-full mb-3">Avaliações reais</span>
                <h2 className="text-2xl font-extrabold text-gray-800">O que estão falando do PoolDay</h2>
                <p className="text-gray-500 mt-1 text-sm">Avaliações de quem reservou e usou o espaço.</p>
              </div>
            </Reveal>
            <div className="space-y-4">
              {reviews.map((r, i) => (
                <Reveal key={r.id} delay={i * 70}>
                  <div className="bg-white border border-gray-100 rounded-3xl p-5 shadow-sm">
                    <div className="flex items-center gap-0.5 mb-3">
                      {Array.from({ length: 5 }).map((_, s) => (
                        <Star
                          key={s}
                          size={15}
                          className={s < (r.rating || 0) ? 'text-orange-500 fill-orange-500' : 'text-gray-200 fill-gray-200'}
                        />
                      ))}
                    </div>
                    <p className="text-gray-600 text-sm leading-relaxed mb-4">"{r.comment}"</p>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-primary-500 rounded-full flex items-center justify-center text-white font-bold text-sm shrink-0">
                        {initialsOf(r.reviewer?.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-800 text-sm truncate">{r.reviewer?.name || 'Cliente PoolDay'}</p>
                        <p className="text-gray-400 text-xs truncate">
                          {r.property?.name}
                          {r.property?.city ? ` · ${r.property.city}` : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="bg-gray-50 py-14 px-4">
        <div className="max-w-2xl mx-auto">
          <Reveal>
            <h2 className="text-2xl font-extrabold text-gray-800 mb-6">Perguntas frequentes</h2>
          </Reveal>
          <div className="space-y-3">
            {FAQS.map((faq, i) => (
              <Reveal key={i} delay={i * 50}>
                <FaqItem {...faq} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

    </div>
  )
}
