import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { Plus, LayoutDashboard, CreditCard, Calendar, Eye, Edit, Trash2, CheckCircle, XCircle, Clock, Link2, ShieldCheck, MessageCircle, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import { bookingLabelBR, lastDay } from '../lib/bookingPeriod'
import { clearPropertyDraft, loadPropertyDraft } from '../lib/propertyDraft'
import HostVerificationCard from '../components/host/HostVerificationCard'
import PropertyReviewNotice from '../components/host/PropertyReviewNotice'
import HostCpfCard from '../components/host/HostCpfCard'

function ActionButton({ icon, label, onClick, variant = 'primary', disabled = false }) {
  const hover = variant === 'danger' ? 'hover:text-red-500 hover:bg-red-50'
    : variant === 'warning' ? 'hover:text-yellow-500 hover:bg-yellow-50'
    : 'hover:text-primary-500 hover:bg-primary-50'
  return (
    <button onClick={onClick} title={label} aria-label={label} disabled={disabled}
      className={`group relative flex items-center gap-1 p-2 text-gray-400 ${hover} rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed`}>
      {icon}
      <span className="sm:hidden text-xs font-medium">{label}</span>
      <span className="hidden sm:group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 bg-gray-800 text-white text-[11px] rounded whitespace-nowrap z-20 pointer-events-none shadow-lg">{label}</span>
    </button>
  )
}

export default function HostDashboard() {
  const { user, profile, fetchProfile } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [tab, setTab] = useState(() => searchParams.get('tab') === 'pagamentos' ? 'pagamentos' : 'dashboard')
  const handledMpReturn = useRef(false)
  const propertiesRequest = useRef(0)
  const [properties, setProperties] = useState([])
  const [bookings, setBookings] = useState([])
  const [stats, setStats] = useState({ total: 0, confirmed: 0, pending: 0, revenue: 0, pendingRevenue: 0 })
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState(null)
  const [confirmDiscardDraft, setConfirmDiscardDraft] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [hostCancellation, setHostCancellation] = useState(null)
  const [hostCancelReason, setHostCancelReason] = useState('')
  const [hostCancelLoading, setHostCancelLoading] = useState(false)
  const [verificationDueAt, setVerificationDueAt] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (user) { fetchProperties(); fetchBookings(); fetchVerificationDeadline() }
  }, [user])

  useEffect(() => {
    if (!user?.id || typeof window === 'undefined') return
    const refresh = () => {
      if (document.visibilityState === 'hidden') return
      fetchProperties()
      fetchBookings()
      fetchVerificationDeadline()
      setDraft(loadPropertyDraft(window.localStorage, user.id))
    }
    setDraft(loadPropertyDraft(window.localStorage, user.id))
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [user?.id])

  useEffect(() => {
    const hasResult = searchParams.has('mp_connected') || searchParams.has('mp_error')
    if (!hasResult) {
      handledMpReturn.current = false
      return
    }
    if (!user?.id || handledMpReturn.current) return
    handledMpReturn.current = true

    const connected = searchParams.get('mp_connected') === '1' && !searchParams.has('mp_error')
    const accountLocked = searchParams.get('mp_error') === 'conta_bloqueada'
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('mp_connected')
    nextParams.delete('mp_error')
    nextParams.set('tab', 'pagamentos')
    // Consume the callback before refreshing so remounts/back navigation cannot replay it.
    setSearchParams(nextParams, { replace: true })
    setTab('pagamentos')

    const toastOptions = { id: 'mercado-pago-connection' }
    if (!connected) {
      toast.error(accountLocked ? 'Você tem reserva paga em aberto, então não dá para trocar a conta Mercado Pago agora. Reconecte a mesma conta ou aguarde a diária.' : 'Não foi possível conectar o Mercado Pago. Tente novamente.', { ...toastOptions, duration: accountLocked ? 8000 : undefined })
      return
    }
    fetchProfile(user.id, { background: true }).then(updatedProfile => {
      if (updatedProfile?.mp_connected) {
        toast.success('Conta do Mercado Pago conectada com sucesso!', toastOptions)
      } else {
        toast.error('Não foi possível confirmar a conexão. Atualize a página para verificar.', toastOptions)
      }
    })
  }, [searchParams, setSearchParams, user?.id, fetchProfile])

  async function fetchVerificationDeadline() {
    const { data, error } = await supabase.from('host_verifications').select('due_at').eq('host_id', user.id).maybeSingle()
    if (!error) setVerificationDueAt(data?.due_at || null)
  }

  async function fetchProperties() {
    const request = ++propertiesRequest.current
    const { data, error } = await supabase.from('properties').select('*').eq('host_id', user.id).order('created_at', { ascending: false })
    if (request !== propertiesRequest.current) return
    if (error) toast.error('Não foi possível carregar seus espaços.')
    else setProperties(data || [])
    setLoading(false)
  }

  async function fetchBookings() {
    const { data, error } = await supabase.from('bookings').select('*, properties(name, images)').eq('host_id', user.id).order('created_at', { ascending: false })
    if (error) console.error('fetchBookings error:', error)
    const ids = [...new Set((data || []).map(booking => booking.client_id))]
    const { data: clients } = ids.length ? await supabase.from('public_profiles').select('id,name').in('id', ids) : { data: [] }
    const byId = new Map((clients || []).map(client => [client.id, client]))
    const bk = (data || []).map(booking => ({ ...booking, client: byId.get(booking.client_id) || null }))
    setBookings(bk)
    setStats({
      total: bk.length,
      confirmed: bk.filter(b => ['confirmed', 'completed'].includes(b.status)).length,
      pending: bk.filter(b => b.status === 'pending').length,
      revenue: bk.filter(b => ['confirmed', 'completed'].includes(b.status)).reduce((s, b) => s + Number(b.host_amount || 0), 0),
      pendingRevenue: bk.filter(b => b.status === 'pending').reduce((s, b) => s + Number(b.host_amount || 0), 0),
    })
  }

  const [mpLoading, setMpLoading] = useState(false)

  async function connectMP() {
    setMpLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { toast.error('Sessão expirada. Faça login novamente.'); return }
      const res = await fetch('/api/mp-connect', { headers: { Authorization: `Bearer ${session.access_token}` } })
      const data = await res.json()
      if (data.url) window.location.href = data.url
      else toast.error(data.error || 'Não foi possível iniciar a conexão.')
    } catch {
      toast.error('Erro de rede. Tente novamente.')
    } finally { setMpLoading(false) }
  }

  async function toggleActive(property) {
    const { id, is_active: current } = property
    if (!current && property.moderation_status !== 'approved') return toast.error('O anúncio precisa ser aprovado antes de aparecer nas buscas.')
    if (!current && property.pausado_pela_adm) return toast.error('Este espaço foi pausado pela equipe PoolDay. Fale com o suporte para liberar.')
    if (!current && profile.suspended) return toast.error('Sua conta está suspensa. Entre em contato com o suporte.')
    const { data, error } = await supabase.from('properties').update({ is_active: !current }).eq('id', id).eq('host_id', user.id).select('is_active').single()
    if (error) return toast.error('Não foi possível atualizar o espaço.')
    fetchProperties()
    if (!current && !data?.is_active) return toast.error('O espaço ainda está aguardando aprovação para ser ativado.')
    if (!current) toast.success('Espaço aprovado ativado! Já aparece nas buscas para os clientes.')
    else toast('Espaço pausado. Ele fica oculto das buscas até você reativar.', { icon: '⏸️' })
  }

  async function confirmDelete() {
    if (!deleting) return
    const id = deleting.id
    setDeleting(null)
    const { error, count } = await supabase
      .from('properties')
      .delete({ count: 'exact' })
      .eq('id', id)
    if (error) {
      console.error('delete property error:', error)
      if (error.code === '23503') {
        toast.error('Este espaço tem reservas ou avaliações vinculadas, por isso não pode ser excluído. Pause o espaço para ocultá-lo das buscas.')
      } else {
        toast.error('Não foi possível excluir: ' + (error.message || 'erro desconhecido'))
      }
      return
    }
    if (!count) {
      toast.error('Não foi possível excluir este espaço. Atualize a página e tente novamente.')
      return
    }
    setProperties(prev => prev.filter(p => p.id !== id))
    toast.success('Espaço excluído.')
  }

  async function cancelAsHost() {
    if (!hostCancellation || hostCancelReason.trim().length < 3) return
    setHostCancelLoading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Sua sessão expirou.')
      const response = await fetch('/api/cancel-booking', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ bookingId: hostCancellation.id, action: 'confirm', reason: hostCancelReason }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Não foi possível cancelar.')
      toast.success(data.propertyPaused ? 'Reserva cancelada e reembolso integral enviado ao cliente. Seu espaço foi pausado.' : 'Reserva cancelada.', { duration: 6000 })
      setHostCancellation(null); setHostCancelReason(''); await fetchBookings()
    } catch (error) { toast.error(error.message, { duration: 6000 }) }
    finally { setHostCancelLoading(false) }
  }

  const statusConfig = {
    pending: { label: 'Pendente', color: 'text-yellow-600 bg-yellow-50', icon: <Clock size={14}/> },
    confirmed: { label: 'Confirmada', color: 'text-green-600 bg-green-50', icon: <CheckCircle size={14}/> },
    cancelled: { label: 'Cancelada', color: 'text-red-600 bg-red-50', icon: <XCircle size={14}/> },
    completed: { label: 'Concluída', color: 'text-gray-600 bg-gray-100', icon: <CheckCircle size={14}/> },
  }
  const hostStatus = booking => booking.payment_state === 'refund_pending' ? { label: 'Reembolso em análise', color: 'text-amber-700 bg-amber-50', icon: <Clock size={14}/> }
    : booking.payment_state === 'deposit_paid' || booking.payment_state === 'awaiting_balance' ? { label: 'Entrada paga', color: 'text-blue-700 bg-blue-50', icon: <CreditCard size={14}/> }
      : statusConfig[booking.status] || statusConfig.pending
  const promoUsed = bookings.filter(b => b.promotion_applied && (
    ['confirmed', 'completed'].includes(b.status)
    || (b.status === 'pending' && (
      (b.payment_state === 'awaiting_first_payment' && new Date(b.hold_expires_at) > new Date())
      || ['deposit_paid', 'awaiting_balance', 'fully_paid', 'refund_pending'].includes(b.payment_state)
    ))
  )).length
  const promoRemaining = Math.max(0, 3 - promoUsed)

  if (!profile || profile.role !== 'host') {
    return (
      <div className="min-h-screen flex items-center justify-center text-center p-8">
        <div>
          <p className="text-5xl mb-4">🔒</p>
          <h2 className="text-xl font-bold mb-2">Área exclusiva para anfitriões</h2>
          <p className="text-gray-500 mb-4">Crie uma conta como anfitrião para acessar.</p>
          <Link to="/cadastro?role=host" className="btn-primary">Criar conta de anfitrião</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Dashboard do Anfitrião</h1>
            <p className="text-gray-500 text-sm">Gerencie seus espaços e reservas</p>
          </div>
          <Link to="/anfitriao/nova-piscina" className="btn-primary flex items-center gap-2 text-sm">
            <Plus size={18} /> Novo Espaço
          </Link>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          <button onClick={() => setTab('dashboard')} className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all ${tab === 'dashboard' ? 'bg-primary-500 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'}`}>
            <LayoutDashboard size={16}/> Dashboard
          </button>
          <button onClick={() => setTab('pagamentos')} className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all ${tab === 'pagamentos' ? 'bg-primary-500 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'}`}>
            <CreditCard size={16}/> Pagamentos
          </button>
        </div>

        {tab === 'dashboard' && (
          <>
            <PropertyReviewNotice properties={properties} needsVerification={!profile?.verified}/>
            {draft && <div className="rounded-2xl border border-primary-200 bg-primary-50 p-4 mb-5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-52"><p className="font-bold text-primary-800 text-sm">Você tem um espaço em rascunho</p><p className="text-xs text-primary-700 mt-1">Salvo neste aparelho. Continue de onde parou antes de enviar para análise.</p></div>
                <Link to="/anfitriao/cadastrar-espaco" className="btn-primary text-sm">Continuar cadastro</Link>
                <button type="button" onClick={() => setConfirmDiscardDraft(true)} className="text-xs font-semibold text-gray-500 hover:text-red-600">Descartar</button>
              </div>
              {confirmDiscardDraft && <div className="mt-4 rounded-xl border border-red-200 bg-white p-3" role="alertdialog" aria-label="Descartar rascunho">
                <p className="text-sm font-semibold text-gray-800">Descartar este rascunho?</p>
                <p className="text-xs text-gray-600 mt-1">As fotos já enviadas podem continuar armazenadas.</p>
                <div className="flex gap-3 mt-3">
                  <button type="button" onClick={() => setConfirmDiscardDraft(false)} className="text-sm font-semibold text-gray-600">Cancelar</button>
                  <button type="button" onClick={() => { clearPropertyDraft(window.localStorage, user.id); setDraft(null); setConfirmDiscardDraft(false) }} className="text-sm font-semibold text-red-700">Sim, descartar</button>
                </div>
              </div>}
            </div>}
            <HostCpfCard userId={user?.id}/>
            <div className="bg-gradient-to-r from-orange-50 to-primary-50 border border-orange-100 rounded-2xl p-4 mb-6">
              <p className="font-bold text-gray-800 text-sm">🎁 Oferta de lançamento: 3 reservas com taxa zero</p>
              <p className="text-gray-600 text-xs mt-1">{promoRemaining > 0 ? `Você ainda tem ${promoRemaining} reserva${promoRemaining > 1 ? 's' : ''} recebendo 100% do valor anunciado.` : 'Suas 3 reservas promocionais foram utilizadas. Nas próximas, a taxa do anfitrião é de 7%.'}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 mb-6"><p className="text-blue-800 text-xs">Após o pagamento, combine a chegada com o cliente pelo chat da reserva.</p><a href="https://wa.me/5582996987838?text=Ol%C3%A1%2C%20equipe%20PoolDay!%20Sou%20anfitri%C3%A3o%20e%20preciso%20de%20ajuda." target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-green-700"><MessageCircle size={14}/>Suporte PoolDay</a></div>

            {/* Metricas */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              {[
                { label: 'Total Reservas', value: stats.total, color: 'text-primary-500' },
                { label: 'Confirmadas', value: stats.confirmed, color: 'text-green-500' },
                { label: 'Pendentes', value: stats.pending, color: 'text-yellow-500' },
                { label: 'Receita prevista', value: `R$ ${stats.revenue.toLocaleString('pt-BR', {minimumFractionDigits: 2})}`, color: 'text-primary-500' },
              ].map((s, i) => (
                <div key={i} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
                  <p className="text-gray-500 text-xs uppercase font-semibold mb-1">{s.label}</p>
                  <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                </div>
              ))}
            </div>

            {/* Minhas piscinas */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
              <div className="flex items-center justify-between gap-3 mb-4"><h2 className="font-bold text-gray-800">Meus Espaços</h2><button type="button" onClick={fetchProperties} className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"><RefreshCw size={14}/>Atualizar espaços</button></div>
              {loading ? <p className="text-gray-400 text-sm">Carregando...</p> : properties.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-400 mb-3">Nenhum espaço cadastrado ainda.</p>
                  <Link to="/anfitriao/nova-piscina" className="btn-primary text-sm">Cadastrar primeiro espaço</Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {properties.map(p => (
                    <div key={p.id} className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 p-3 rounded-xl border border-gray-100 hover:bg-gray-50">
                      <div className="flex items-center gap-4 flex-1 min-w-0">
                        <img src={p.images?.[0] || 'https://images.unsplash.com/photo-1575429198097-0414ec08e8cd?w=100'} alt={p.name} className="w-16 h-16 rounded-xl object-cover shrink-0" />
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-gray-800 truncate">{p.name}</h3>
                          <p className="text-sm text-gray-500">{p.city} • R$ {Number(p.price_per_day || p.price_per_hour).toLocaleString('pt-BR')}/diária</p>
                          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${p.moderation_status === 'rejected' ? 'text-red-700 bg-red-50' : p.moderation_status !== 'approved' || p.pausado_pela_adm ? 'text-amber-700 bg-amber-50' : p.is_active ? 'text-green-600 bg-green-50' : 'text-gray-500 bg-gray-100'}`}>
                            {p.moderation_status === 'rejected' ? 'Ajustes solicitados' : p.moderation_status !== 'approved' ? 'Em análise' : p.pausado_pela_adm ? 'Pausado pela equipe PoolDay' : p.is_active ? 'Ativo · aprovado' : 'Pausado · aprovado'}
                          </span>
                          {p.pausado_pela_adm && p.moderation_status === 'approved' && <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mt-2">Este espaço está fora das buscas e só a equipe PoolDay pode liberar. <a className="font-semibold underline" href="https://wa.me/5582996987838" target="_blank" rel="noopener noreferrer">Falar com o suporte</a></p>}
                          {p.moderation_note && <p className="text-xs text-gray-500 mt-2 break-words">Equipe PoolDay: {p.moderation_note}</p>}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 sm:gap-2">
                        <ActionButton icon={<Eye size={16}/>} label="Ver" onClick={() => navigate(`/espaco/${p.id}`)} />
                        <ActionButton icon={<Calendar size={16}/>} label="Disponibilidade" onClick={() => navigate(`/anfitriao/${p.id}/calendario`)} />
                        <ActionButton icon={<Edit size={16}/>} label="Editar" onClick={() => navigate(`/anfitriao/editar/${p.id}`)} />
                        <ActionButton icon={p.is_active ? <XCircle size={16}/> : <CheckCircle size={16}/>} label={p.is_active ? 'Pausar' : p.moderation_status !== 'approved' ? 'Aguarda aprovação' : p.pausado_pela_adm ? 'Pausado pelo PoolDay' : 'Ativar'} disabled={!p.is_active && (p.moderation_status !== 'approved' || p.pausado_pela_adm || profile.suspended)} onClick={() => toggleActive(p)} variant="warning" />
                        <ActionButton icon={<Trash2 size={16}/>} label="Excluir" onClick={() => setDeleting(p)} variant="danger" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <HostVerificationCard dueAt={verificationDueAt} verified={profile?.verified} userId={user?.id}/>

            {/* Reservas */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
              <h2 className="font-bold text-gray-800 mb-4">Todas as Reservas</h2>
              {bookings.length === 0 ? <p className="text-gray-400 text-sm">Nenhuma reserva ainda.</p> : (
                <div className="space-y-3">
                  {bookings.map(b => {
                    const st = hostStatus(b)
                    return (
                      <div key={b.id} className="flex items-center gap-4 p-3 rounded-xl border border-gray-100">
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-800 truncate">{b.properties?.name}</p>
                          <p className="text-sm text-gray-500">{b.client?.name} • {bookingLabelBR(b)}</p>
                          {lastDay(b) > b.date && <p className="text-xs text-gray-500">{b.overnight ? 'O grupo dorme no espaço' : 'O grupo sai à noite e volta no dia seguinte'}</p>}
                          <p className="text-sm font-medium text-gray-700">Você recebe R$ {Number(b.host_amount ?? b.total_amount).toLocaleString('pt-BR', {minimumFractionDigits:2})} <span className="text-xs font-normal text-gray-500">antes da tarifa do Mercado Pago</span></p>
                          {Number(b.paid_amount || 0) > 0 && <p className="text-xs text-gray-500">Cliente pagou: R$ {Number(b.paid_amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}{Number(b.paid_amount) < Number(b.total_amount) ? ` · falta R$ ${(Number(b.total_amount) - Number(b.paid_amount)).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : ''}</p>}
                          {b.promotion_applied && b.status !== 'cancelled' && <span className="inline-flex mt-1 text-[11px] font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded-full">Taxa zero · você recebe 100%</span>}
                        </div>
                        <div className="flex flex-col items-end gap-2"><span className={`flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full ${st.color}`}>{st.icon} {st.label}</span>
                          {Number(b.paid_amount) > 0 && ['pending','confirmed','completed'].includes(b.status) && <Link to={`/reserva/${b.id}/chat`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:underline"><MessageCircle size={13}/>Conversa</Link>}
                          {['pending','confirmed'].includes(b.status) && b.payment_state !== 'refund_pending' && b.date >= new Date().toISOString().slice(0,10) && !(Number(b.paid_amount) > 0) && <button onClick={() => { setHostCancellation(b); setHostCancelReason('') }} className="text-[11px] font-semibold text-red-500 hover:underline">Não consigo receber</button>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'pagamentos' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
              <h2 className="font-bold text-gray-800 mb-2 flex items-center gap-2">
                <ShieldCheck size={20} className="text-primary-500" /> Conta Mercado Pago
              </h2>
              {profile?.mp_connected ? (
                <div className="flex items-center gap-3 bg-green-50 border border-green-100 rounded-xl p-4">
                  <CheckCircle size={22} className="text-green-600 shrink-0" />
                  <div>
                    <p className="font-semibold text-green-700 text-sm">Conta conectada</p>
                    <p className="text-green-600 text-xs mt-0.5">Você já pode receber pagamentos diretamente na sua conta Mercado Pago.</p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 bg-yellow-50 border border-yellow-100 rounded-xl p-4">
                  <div className="flex-1">
                    <p className="font-semibold text-yellow-700 text-sm">Conta não conectada</p>
                    <p className="text-yellow-600 text-xs mt-0.5">Conecte sua conta Mercado Pago pra receber os pagamentos das suas reservas automaticamente.</p>
                  </div>
                  <button
                    onClick={connectMP}
                    disabled={mpLoading}
                    className="btn-primary flex items-center justify-center gap-2 text-sm whitespace-nowrap disabled:opacity-60"
                  >
                    <Link2 size={16} /> {mpLoading ? 'Abrindo...' : 'Conectar Mercado Pago'}
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
              <h2 className="font-bold text-gray-800 mb-2">Pagamentos via Mercado Pago</h2>
              <p className="text-gray-500 text-sm mb-2">Os repasses são processados automaticamente. As 3 primeiras reservas confirmadas têm taxa zero; depois, você paga 7% sobre a diária. O cliente paga 8% de taxa de serviço em todas as reservas. Reservas pagas não podem ser canceladas pelo site: se tiver um imprevisto, fale com o suporte PoolDay.</p>
              <p className="text-xs text-primary-600 font-semibold mb-6">Promoção: {promoRemaining} de 3 reservas sem taxa disponíveis.</p>
              <div className="grid md:grid-cols-3 gap-4">
                <div className="bg-green-50 rounded-xl p-5">
                  <p className="text-xs text-green-600 font-semibold uppercase">Receita prevista das reservas</p>
                  <p className="text-2xl font-bold text-green-700 mt-1">R$ {stats.revenue.toLocaleString('pt-BR', {minimumFractionDigits:2})}</p>
                </div>
                <div className="bg-yellow-50 rounded-xl p-5">
                  <p className="text-xs text-yellow-600 font-semibold uppercase">Pendente</p>
                  <p className="text-2xl font-bold text-yellow-700 mt-1">R$ {stats.pendingRevenue.toLocaleString('pt-BR', {minimumFractionDigits:2})}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-5">
                  <p className="text-xs text-gray-500 font-semibold uppercase">Reservas confirmadas</p>
                  <p className="text-2xl font-bold text-gray-700 mt-1">{stats.confirmed}</p>
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-4">Estes valores são calculados pelas reservas e não representam saldo disponível ou repasse concluído. Confira tarifas do meio de pagamento, estornos e liberação do saldo no Mercado Pago.</p>
            </div>
          </div>
        )}
      </div>

      {/* Modal de confirmacao de exclusao (#5) */}
      {deleting && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setDeleting(null)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
              <Trash2 size={22} className="text-red-500" />
            </div>
            <h3 className="font-bold text-gray-800 text-lg text-center mb-1">Excluir espaço?</h3>
            <p className="text-gray-500 text-sm text-center mb-1">
              Você está prestes a excluir <b className="text-gray-700">{deleting.name}</b>.
            </p>
            <p className="text-gray-400 text-xs text-center mb-5">Esta ação é permanente e não pode ser desfeita.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleting(null)} className="flex-1 py-2.5 rounded-xl border border-gray-200 font-semibold text-sm text-gray-600 hover:bg-gray-50 transition-colors">Cancelar</button>
              <button onClick={confirmDelete} className="flex-1 py-2.5 rounded-xl bg-red-500 text-white font-semibold text-sm hover:bg-red-600 transition-colors">Excluir</button>
            </div>
          </div>
        </div>
      )}

      {hostCancellation && (
        <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4" onClick={() => !hostCancelLoading && setHostCancellation(null)}>
          <div className="bg-white rounded-3xl p-6 w-full max-w-md" onClick={event => event.stopPropagation()}>
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto"><XCircle size={23} className="text-red-500"/></div>
            <h3 className="font-extrabold text-xl text-center mt-4">Cancelar esta reserva?</h3>
            <p className="text-sm text-gray-500 text-center mt-2">O cliente receberá reembolso integral. O cancelamento ficará registrado para a equipe PoolDay.</p>
            <label className="text-xs font-bold uppercase text-gray-500 block mt-5 mb-1.5">Por que você não poderá receber?</label>
            <textarea className="input-field min-h-24 resize-y" maxLength={500} value={hostCancelReason} onChange={event => setHostCancelReason(event.target.value)} placeholder="Explique brevemente o motivo" />
            <div className="grid grid-cols-2 gap-3 mt-5"><button className="btn-secondary" disabled={hostCancelLoading} onClick={() => setHostCancellation(null)}>Voltar</button><button className="rounded-xl bg-red-500 text-white font-bold px-4 py-3 disabled:opacity-50" disabled={hostCancelLoading || hostCancelReason.trim().length < 3} onClick={cancelAsHost}>{hostCancelLoading ? 'Processando...' : 'Cancelar reserva'}</button></div>
          </div>
        </div>
      )}
    </div>
  )
}
