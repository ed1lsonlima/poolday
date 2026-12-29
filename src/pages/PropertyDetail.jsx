import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useClientesAbertos } from '../lib/clientesAbertos'
import ListaEspera from '../components/common/ListaEspera'
import { useAuth } from '../context/AuthContext'
import { MapPin, Users, Clock, Shield, Star, ChevronLeft, ChevronRight, Heart, Share2, CheckCircle, Play, X } from 'lucide-react'
import toast from 'react-hot-toast'
import GreenCheck from '../components/common/GreenCheck'
import BookingCalendar from '../components/common/BookingCalendar'
import { guestTotal } from '../lib/hostPricing'
import { withReviewAuthors } from '../lib/publicProfiles'
import { publicFirstName } from '../lib/propertySafety'
import { paymentPlanForDate } from '../lib/bookingPolicy'
import { metaDoEspaco } from '../lib/espacoPublico'
import { aplicarMeta } from '../lib/metaTags'
import { nextPeriod, periodDays, periodError, periodLabel, stayText } from '../lib/bookingPeriod'

export default function PropertyDetail() {
  const { id } = useParams()
  const { user, isAdmin } = useAuth()
  const clientesAbertos = useClientesAbertos()
  const reservasFechadas = clientesAbertos === false && !isAdmin
  const navigate = useNavigate()
  const [property, setProperty] = useState(null)
  const [host, setHost] = useState(null)
  const [acceptedNoRefund, setAcceptedNoRefund] = useState(false)
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [imgIndex, setImgIndex] = useState(0)
  const [selectedDate, setSelectedDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const selectedDays = Math.max(1, periodDays(selectedDate, endDate))
  const [bookingLoading, setBookingLoading] = useState(false)
  const [isFav, setIsFav] = useState(false)
  const [unavailableDates, setUnavailableDates] = useState(new Set())
  const [quote, setQuote] = useState(null)
  const [quoteLoading, setQuoteLoading] = useState(false)
  const [lightbox, setLightbox] = useState(false)
  const [videoOpen, setVideoOpen] = useState(false)
  const propertyRequest = useRef(0)

  useEffect(() => {
    const request = ++propertyRequest.current
    setLoading(true); setProperty(null); setHost(null); setReviews([]); setImgIndex(0); setSelectedDate(''); setEndDate(''); setUnavailableDates(new Set()); setLightbox(false); setVideoOpen(false)
    fetchProperty(request)
    return () => { propertyRequest.current++ }
  }, [id])
  useEffect(() => { if (user && property) checkFavorite() }, [user, property])
  useEffect(() => { if (property && property.id !== 'exemplo') fetchUnavailable() }, [property])
  useEffect(() => {
    if (!property) { setQuote(null); return }
    if (property.id === 'exemplo') { setQuote(null); setQuoteLoading(false); return }
    const controller = new AbortController()
    setQuote(null)
    setQuoteLoading(true)
    fetch(`/api/booking-quote?propertyId=${encodeURIComponent(property.id)}&days=${selectedDays}`, { signal: controller.signal })
      .then(async response => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Não foi possível consultar o preço.')
        const holdKey = user ? `poolday:hold:${user.id}:${property.id}:${selectedDate}:${endDate || selectedDate}` : null
        let saved = null
        try { if (holdKey) saved = JSON.parse(sessionStorage.getItem(holdKey) || 'null') } catch { /* ignora rascunho inválido */ }
        if (saved?.totalAmount && Date.parse(saved.holdExpiresAt) > Date.now()) {
          setQuote({ listedPrice: saved.listedPrice, guestServiceFee: saved.guestServiceFee, totalAmount: saved.totalAmount })
        } else setQuote(data)
      })
      .catch(error => { if (error.name !== 'AbortError') toast.error(error.message) })
      .finally(() => { if (!controller.signal.aborted) setQuoteLoading(false) })
    return () => controller.abort()
  }, [property?.id, selectedDate, endDate, user?.id])
  useEffect(() => {
    if (!lightbox && !videoOpen) return
    const onKey = e => { if (e.key === 'Escape') { setLightbox(false); setVideoOpen(false) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox, videoOpen])

  async function fetchProperty(request) {
    // Só no ambiente local: /espaco/exemplo mostra um espaço fictício para fotos de divulgação.
    if (import.meta.env.DEV && id === 'exemplo') {
      const { espacoExemplo, anfitriaoExemplo } = await import('../dev/espacoExemplo')
      setProperty(espacoExemplo); setHost(anfitriaoExemplo); setLoading(false)
      return
    }
    const { data } = await supabase.from('property_listings').select('*').eq('id', id).single()
    if (request !== propertyRequest.current) return
    if (!data) { navigate('/explorar'); return }
    setProperty(data)
    aplicarMeta(metaDoEspaco(data))
    const [{ data: hostData }, { data: reviewData }] = await Promise.all([
      supabase.from('public_profiles').select('name, created_at').eq('id', data.host_id).single(),
      supabase.from('reviews').select('rating, comment, created_at, reviewer_id').eq('property_id', id).order('created_at', { ascending: false }).limit(20),
    ])
    if (request !== propertyRequest.current) return
    setHost(hostData)
    setReviews(await withReviewAuthors(reviewData || []))
    setLoading(false)
  }

  async function checkFavorite() {
    const { data } = await supabase.from('favorites').select('id').eq('user_id', user.id).eq('property_id', property.id).maybeSingle()
    setIsFav(!!data)
  }

  async function fetchUnavailable() {
    // RPC (SECURITY DEFINER) que devolve SO as datas indisponiveis do espaco
    // (bloqueadas + reservadas), sem expor quem reservou. Funciona pra qualquer visitante.
    const { data, error } = await supabase.rpc('get_unavailable_dates', { p_property_id: property.id })
    if (error) { console.error('get_unavailable_dates error:', error); return }
    setUnavailableDates(new Set((data || []).map(r => r.unavailable_date)))
  }

  async function toggleFavorite() {
    if (!user) { toast('Faça login para salvar favoritos'); navigate('/entrar'); return }
    if (isFav) {
      setIsFav(false)
      await supabase.from('favorites').delete().eq('user_id', user.id).eq('property_id', property.id)
    } else {
      setIsFav(true)
      const { error } = await supabase.from('favorites').insert({ user_id: user.id, property_id: property.id })
      if (error && error.code !== '23505') setIsFav(false)
      else toast.success('Salvo nos favoritos!')
    }
  }

  async function handleShare() {
    const url = window.location.href
    const text = `${property.name} em ${property.city} — reserve a diária pelo PoolDay`
    if (navigator.share) {
      try { await navigator.share({ title: property.name, text, url }) } catch { /* cancelado */ }
    } else {
      await navigator.clipboard.writeText(url)
      toast.success('Link copiado!')
    }
  }

  const maxDays = Number(property?.max_booking_days) || 1
  const overnight = selectedDays > 1 && property?.allows_overnight === true
  const periodOptions = { maxDays, availableWeekdays: property?.available_days, unavailable: unavailableDates }

  function chooseDay(day) {
    const next = nextPeriod({ start: selectedDate, end: endDate }, day, periodOptions)
    if (next.error) toast.error(next.error)
    setSelectedDate(next.start)
    setEndDate(next.end)
  }

  async function handleBooking() {
    if (reservasFechadas) { toast('As reservas abrem em breve. Deixe seu WhatsApp para ser avisado.'); return }
    if (!user) { toast.error('Faça login para reservar!'); navigate('/entrar'); return }
    if (!selectedDate) { toast.error('Selecione uma data!'); return }
    if (!quote || quoteLoading) { toast.error('Aguarde o cálculo do valor total.'); return }
    if (!acceptedNoRefund) { toast.error('Marque que leu e concorda: reserva paga não tem cancelamento nem reembolso.'); document.getElementById('aceite-sem-reembolso')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }

    const invalidPeriod = periodError(selectedDate, endDate, periodOptions)
    if (invalidPeriod) { toast.error(invalidPeriod); return }

    setBookingLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Sua sessão expirou. Entre novamente.')

      // Guarda a reserva temporária no navegador para retomar o mesmo checkout
      // se a internet cair depois de o servidor criar a preferência de pagamento.
      const holdKey = `poolday:hold:${user.id}:${property.id}:${selectedDate}:${endDate || selectedDate}`
      let savedHold = null
      try { savedHold = JSON.parse(sessionStorage.getItem(holdKey) || 'null') } catch { sessionStorage.removeItem(holdKey) }
      let bookingId = savedHold?.bookingId && new Date(savedHold.holdExpiresAt).getTime() > Date.now() && Math.round(Number(savedHold.totalAmount) * 100) === Math.round(Number(quote.totalAmount) * 100) ? savedHold.bookingId : null

      if (!bookingId) {
        const bookingRes = await fetch('/api/create-booking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ propertyId: property.id, date: selectedDate, endDate: endDate || selectedDate, overnight, expectedTotal: quote.totalAmount }),
        })
        const bookingData = await bookingRes.json()
        if (bookingData.error === 'data_indisponivel') { setSelectedDate(''); setEndDate(''); fetchUnavailable() }
        if (!bookingRes.ok || !bookingData.bookingId) throw new Error(bookingData.message || bookingData.error || 'Não foi possível reservar esta data.')
        bookingId = bookingData.bookingId
        sessionStorage.setItem(holdKey, JSON.stringify({ bookingId, holdExpiresAt: bookingData.holdExpiresAt, totalAmount: Number(bookingData.totalAmount), listedPrice: Number(quote.listedPrice), guestServiceFee: Number(bookingData.guestServiceFee) }))
      }

      // O valor final é recalculado NO SERVIDOR a partir do preço real do espaço.
      const res = await fetch('/api/create-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ bookingId, expectedTotal: quote.totalAmount }),
      })
      const data = await res.json()
      if (data.init_point) {
        window.location.href = data.init_point
      } else if (data.error === 'host_sem_mp') {
        toast.error('Este anfitrião ainda não ativou os pagamentos. Tente outro espaço ou volte em breve.', { duration: 5000 })
        await fetch('/api/cancel-booking', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ bookingId, action: 'confirm', reason: 'O anfitrião ainda não ativou os pagamentos.' }),
        })
        sessionStorage.removeItem(holdKey)
      } else if (res.status === 409) {
        sessionStorage.removeItem(holdKey)
        throw new Error(data.error || 'A reserva temporária expirou. Clique novamente para tentar de novo.')
      } else {
        throw new Error(data.error || 'Erro ao criar pagamento')
      }
    } catch (err) {
      toast.error(err.message || 'Erro ao processar reserva. Tente novamente.')
      console.error(err)
    } finally { setBookingLoading(false) }
  }

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full" />
    </div>
  )

  if (!property) return null
  const images = property.images?.length ? property.images : ['https://images.unsplash.com/photo-1575429198097-0414ec08e8cd?w=800&q=80']
  const dailyPrice = Number(property.price_per_day ?? property.price_per_hour ?? 0)
  const dailyTotal = guestTotal(dailyPrice)
  const listedPrice = Number(quote?.listedPrice ?? dailyPrice * selectedDays)
  const totalAmount = quote ? Number(quote.totalAmount) : guestTotal(listedPrice)
  const paymentSummary = selectedDate && quote ? paymentPlanForDate(selectedDate, totalAmount) : null
  const avgRating = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0

  return (
    <div className="min-h-screen bg-white pb-24 lg:pb-0">
      {/* Galeria */}
      <div className="relative h-72 md:h-96 bg-gray-100 overflow-hidden">
        <img src={images[imgIndex]} alt={property.name} onClick={() => setLightbox(true)} className="w-full h-full object-cover cursor-zoom-in" />
        {images.length > 1 && (
          <>
            <button aria-label="Foto anterior" onClick={() => setImgIndex(i => (i - 1 + images.length) % images.length)} className="absolute left-4 top-1/2 -translate-y-1/2 bg-white/90 rounded-full p-2 shadow hover:bg-white">
              <ChevronLeft size={20}/>
            </button>
            <button aria-label="Próxima foto" onClick={() => setImgIndex(i => (i + 1) % images.length)} className="absolute right-4 top-1/2 -translate-y-1/2 bg-white/90 rounded-full p-2 shadow hover:bg-white">
              <ChevronRight size={20}/>
            </button>
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
              {images.map((_, i) => <div key={i} className={`w-2 h-2 rounded-full transition-all ${i === imgIndex ? 'bg-white w-4' : 'bg-white/60'}`} />)}
            </div>
          </>
        )}
        {property.video_url && <button type="button" onClick={() => setVideoOpen(true)} className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 bg-white/95 rounded-full px-4 py-2.5 text-sm font-semibold text-gray-800 shadow hover:bg-white"><Play size={16} className="fill-current"/>Ver vídeo</button>}
        <div className="absolute top-4 left-4 flex gap-2">
          <button aria-label="Voltar" onClick={() => navigate(-1)} className="bg-white/90 backdrop-blur-sm rounded-full p-2 hover:bg-white shadow"><ChevronLeft size={20}/></button>
        </div>
        <div className="absolute top-4 right-4 flex gap-2">
          <button aria-label="Compartilhar espaço" onClick={handleShare} className="bg-white/90 backdrop-blur-sm rounded-full p-2 hover:bg-white shadow">
            <Share2 size={20} className="text-gray-600" />
          </button>
          <button aria-label={isFav ? 'Remover dos favoritos' : 'Salvar nos favoritos'} onClick={toggleFavorite} className="bg-white/90 backdrop-blur-sm rounded-full p-2 hover:bg-white shadow">
            <Heart size={20} className={isFav ? 'text-red-500 fill-red-500' : 'text-gray-600'} />
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-4 mb-2">
              <h1 className="text-2xl font-bold text-gray-800">{property.name}</h1>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-500 mb-4">
              {reviews.length > 0 && (
                <div className="flex items-center gap-1 font-semibold text-gray-700">
                  <Star size={14} className="text-yellow-400 fill-yellow-400"/>{avgRating.toFixed(1)} ({reviews.length})
                </div>
              )}
              <div className="flex items-center gap-1"><MapPin size={14}/>{property.city} — BR</div>
              <div className="flex items-center gap-1"><Users size={14}/>Até {property.max_capacity} pessoas</div>
              <div className="flex items-center gap-1"><Clock size={14}/>{maxDays > 1 ? `De 1 a ${maxDays} dias` : 'Diária completa'}</div>
            </div>

            <div className="flex flex-wrap gap-2 mb-6">
              {[
                { icon: <Users size={14}/>, label: `Até ${property.max_capacity} pessoas` },
                { icon: <Clock size={14}/>, label: 'Reserva garantida' },
                { icon: <Shield size={14}/>, label: 'Pagamento seguro' },
              ].map((tag, i) => (
                <span key={i} className="flex items-center gap-1.5 bg-gray-100 text-gray-600 text-xs font-medium px-3 py-1.5 rounded-full">{tag.icon}{tag.label}</span>
              ))}
            </div>

            <div className="border-t pt-5 mb-5">
              <Link to={`/anfitriao/${property.host_id}/perfil`} className="flex items-center gap-3 group">
                <div className="w-10 h-10 bg-primary-500 rounded-full flex items-center justify-center text-white font-bold">
                  {host?.name?.charAt(0)?.toUpperCase() || 'A'}
                </div>
                <div>
                  <p className="font-semibold text-gray-800 group-hover:text-primary-500 transition-colors">Anfitrião: {publicFirstName(host?.name)}</p>
                  <p className="text-xs text-gray-400">Ver perfil</p>
                </div>
              </Link>
            </div>

            {property.description && (
              <div className="border-t pt-5 mb-5">
                <h2 className="font-bold text-gray-800 mb-2">Sobre o espaço</h2>
                <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-line">{property.description}</p>
              </div>
            )}

            {property.amenities?.length > 0 && (
              <div className="border-t pt-5 mb-5">
                <h2 className="font-bold text-gray-800 mb-3">Comodidades</h2>
                <div className="flex flex-wrap gap-2">
                  {property.amenities.map((a, i) => (
                    <span key={i} className="flex items-center gap-1.5 border border-gray-200 text-gray-600 text-sm px-3 py-1.5 rounded-full">
                      <GreenCheck/>{a}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {property.rules && (
              <div className="border-t pt-5 mb-5">
                <h2 className="font-bold text-gray-800 mb-2">Regras da casa</h2>
                <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-line">{property.rules}</p>
              </div>
            )}

            <div className="border-t pt-5">
              <h2 className="font-bold text-gray-800 mb-2">Localização aproximada</h2>
              <div className="flex items-center gap-2 text-gray-500 text-sm bg-gray-50 rounded-xl p-4">
                <MapPin size={16} className="text-primary-500"/>
                <span>{[property.neighborhood, property.city].filter(Boolean).join(', ')} — BR</span>
              </div>
              <p className="text-xs text-gray-400 mt-2">O endereço completo será compartilhado após a confirmação da reserva.</p>
            </div>

            <div className="border-t pt-5 mt-5">
              <h2 className="font-bold text-gray-800 mb-3">Avaliações</h2>
              {reviews.length === 0 ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1">
                    {[1,2,3,4,5].map(s => <Star key={s} size={18} className="text-gray-200 fill-gray-200"/>)}
                  </div>
                  <p className="text-gray-500 text-sm">Nenhuma avaliação ainda. Seja o primeiro a reservar!</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Star size={20} className="text-yellow-400 fill-yellow-400"/>
                    <span className="font-bold text-gray-800 text-lg">{avgRating.toFixed(1)}</span>
                    <span className="text-gray-500 text-sm">• {reviews.length} avaliaç{reviews.length > 1 ? 'ões' : 'ão'}</span>
                  </div>
                  {reviews.map((r, i) => (
                    <div key={i} className="border border-gray-100 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <div className="w-8 h-8 bg-primary-100 text-primary-600 rounded-full flex items-center justify-center text-sm font-bold">
                          {r.reviewer?.name?.charAt(0)?.toUpperCase() || 'C'}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-gray-800">{r.reviewer?.name || 'Cliente'}</p>
                          <div className="flex items-center gap-0.5">
                            {[1,2,3,4,5].map(s => <Star key={s} size={12} className={s <= r.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200 fill-gray-200'}/>)}
                          </div>
                        </div>
                        <span className="ml-auto text-xs text-gray-400">{new Date(r.created_at).toLocaleDateString('pt-BR')}</span>
                      </div>
                      {r.comment && <p className="text-gray-600 text-sm mt-2">{r.comment}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Booking Card */}
          <div className="lg:w-96 shrink-0">
            <div className="sticky top-20 border-2 border-gray-100 rounded-3xl p-6 shadow-xl">
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-2xl font-bold text-gray-800">R$ {dailyTotal.toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(dailyTotal) ? 0 : 2 })}</span>
                <span className="text-gray-500">/diária</span>
              </div>
              <p className="text-xs text-gray-600 mb-2">Preço final, com a taxa de serviço incluída.</p>
              <div className="mb-4" />

              <div className="space-y-3 mb-4">
                <div>
                  <label className="text-xs font-semibold text-gray-500 uppercase mb-2 block">{maxDays > 1 ? 'Escolha um dia ou mais' : 'Escolha a data'}</label>
                  {maxDays > 1 && <p className="text-xs text-gray-600 mb-2">Para um dia, toque uma vez. Para mais dias, toque no primeiro e no último. Até {maxDays} dias seguidos.</p>}
                  <BookingCalendar
                    value={selectedDate}
                    rangeEnd={endDate}
                    onChange={chooseDay}
                    availableWeekdays={property.available_days}
                    unavailableDates={unavailableDates}
                  />
                  {selectedDate && maxDays > 1 && <div className="flex items-center justify-between gap-3 mt-3 text-sm"><p role="status" className="font-semibold text-gray-800">{endDate ? periodLabel(selectedDate, endDate) : `${periodLabel(selectedDate)} (1 dia)`}</p><button type="button" onClick={() => { setSelectedDate(''); setEndDate('') }} className="min-h-11 text-xs font-semibold text-primary-600">Limpar</button></div>}
                </div>
                <p className="text-xs text-gray-500">A diária inclui o espaço para seu grupo. Respeite o limite de {property.max_capacity} pessoas.</p>
              </div>

              {(property.hora_inicio != null && property.hora_fim != null) && (
                <div className="flex items-start gap-2 text-xs text-gray-500 mb-4 bg-gray-50 rounded-xl p-3">
                  <Clock size={14} className="text-primary-500 shrink-0 mt-0.5"/>
                  {maxDays > 1 ? <span className="space-y-1.5">
                    <span className="block"><b className="text-gray-700">Reserva de 1 dia:</b> {stayText({ start: property.hora_inicio, end: property.hora_fim, days: 1 })}</span>
                    <span className="block"><b className="text-gray-700">Mais de um dia, {property.allows_overnight ? 'pode dormir' : 'sem dormir'}:</b> {stayText({ start: property.hora_inicio, end: property.hora_fim, days: 2, overnight: property.allows_overnight })}</span>
                  </span> : <span>
                    Funciona das <b className="text-gray-700">{String(property.hora_inicio).padStart(2,'0')}h às {String(property.hora_fim).padStart(2,'0')}h</b>. A reserva inclui todo esse período.
                  </span>}
                </div>
              )}

              {reservasFechadas && <div className="mb-3"><ListaEspera compacto/></div>}
              <button onClick={handleBooking} disabled={reservasFechadas || bookingLoading || quoteLoading || !quote || !selectedDate} className="btn-primary w-full text-center mb-3 disabled:opacity-60">
                {bookingLoading ? 'Processando...' : quoteLoading ? 'Calculando total...' : paymentSummary?.paymentPlan === 'deposit' ? `Reservar pagando R$ ${paymentSummary.dueNow.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'Reservar e pagar o total'}
              </button>

              {selectedDate && (
                <div className="text-sm text-gray-600 space-y-1.5 pt-3 border-t">
                  <p className="font-semibold text-gray-800">{periodLabel(selectedDate, endDate)}</p>
                  {property.hora_inicio != null && <p className="text-xs pb-1">{stayText({ start: property.hora_inicio, end: property.hora_fim, days: selectedDays, overnight })}</p>}
                  <div className="flex justify-between"><span>{selectedDays === 1 ? '1 diária' : `${selectedDays} diárias de R$ ${dailyPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}</span><span>R$ {listedPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span></div>
                  {quote?.guestServiceFee > 0 && <div className="flex justify-between"><span>Taxa de serviço PoolDay</span><span>R$ {Number(quote.guestServiceFee).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span></div>}
                  <div className="flex justify-between font-bold text-gray-800 pt-1 border-t"><span>Total a pagar</span><span>{quote ? `R$ ${totalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'Calculando...'}</span></div>
                  <div id="aceite-sem-reembolso" className="rounded-xl bg-amber-50 border border-amber-200 p-3 mt-3 text-xs text-amber-900 space-y-2">
                    <p className="font-bold">Sem cancelamento e sem reembolso</p>
                    <p>Você paga o valor total agora. Depois de pago, a reserva não pode ser cancelada e o valor não é devolvido, inclusive em caso de chuva ou desistência.</p>
                    <label className="flex items-start gap-2 font-semibold cursor-pointer"><input type="checkbox" className="mt-0.5 accent-primary-600" checked={acceptedNoRefund} onChange={event => setAcceptedNoRefund(event.target.checked)} />Li e concordo: esta reserva não tem cancelamento nem reembolso.</label>
                  </div>
                  <Link to="/cancelamento" className="inline-block text-[11px] font-semibold text-primary-600 hover:underline">Ver regras de pagamento e cancelamento</Link>
                </div>
              )}

              <div className="mt-4 flex flex-col gap-2">
                {[
                  { icon: <Shield size={14}/>, text: 'Pagamento 100% seguro via Mercado Pago' },
                  { icon: <CheckCircle size={14}/>, text: 'Reserva garantida' },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-gray-500">
                    <span className="text-green-500">{item.icon}</span>{item.text}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar mobile */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4 flex items-center justify-between lg:hidden z-40">
        <div><span className="font-bold text-gray-800 text-lg">R$ {totalAmount.toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(totalAmount) ? 0 : 2 })}</span><span className="text-gray-500 text-sm"> {selectedDate ? 'total' : '/diária'}</span>{selectedDays > 1 && <span className="block text-xs text-gray-500">{selectedDays} dias</span>}</div>
        <button onClick={handleBooking} disabled={reservasFechadas || bookingLoading || quoteLoading || !quote || !selectedDate} className="btn-primary px-8 py-3 text-sm disabled:opacity-60">
          {bookingLoading ? 'Aguarde...' : paymentSummary?.paymentPlan === 'deposit' ? 'Pagar 50%' : 'Reservar'}
        </button>
      </div>
      {/* Vídeo: só carrega quando a pessoa toca em "Ver vídeo" */}
      {videoOpen && <div role="dialog" aria-modal="true" aria-label="Vídeo do espaço" className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center" onClick={() => setVideoOpen(false)}>
        <button type="button" onClick={() => setVideoOpen(false)} className="absolute top-4 right-4 text-white/80 hover:text-white p-2 z-10" aria-label="Fechar vídeo"><X size={28}/></button>
        <video src={property.video_url} controls autoPlay playsInline className="max-h-[85vh] max-w-[95vw]" onClick={e => e.stopPropagation()}/>
      </div>}

      {/* Lightbox */}
      {lightbox && (
        <div className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center" onClick={() => setLightbox(false)}>
          <button onClick={() => setLightbox(false)} className="absolute top-4 right-4 text-white/80 hover:text-white p-2 z-10" aria-label="Fechar">
            <X size={28} />
          </button>
          <img src={images[imgIndex]} alt={property.name} className="max-h-[90vh] max-w-[95vw] object-contain" onClick={e => e.stopPropagation()} />
          {images.length > 1 && (
            <>
              <button onClick={e => { e.stopPropagation(); setImgIndex(i => (i - 1 + images.length) % images.length) }} className="absolute left-4 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/20 text-white rounded-full p-3">
                <ChevronLeft size={24}/>
              </button>
              <button onClick={e => { e.stopPropagation(); setImgIndex(i => (i + 1) % images.length) }} className="absolute right-4 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/20 text-white rounded-full p-3">
                <ChevronRight size={24}/>
              </button>
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 text-white/70 text-sm">{imgIndex + 1} / {images.length}</div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

