import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { Upload, X, Plus, ChevronLeft } from 'lucide-react'
import toast from 'react-hot-toast'
import ArrivalFields from '../components/common/ArrivalFields'
import { propertyFormError } from '../lib/propertyValidation'
import CityField from '../components/common/CityField'
import ExemplosTexto from '../components/common/ExemplosTexto'
import { EXEMPLOS_DESCRICAO, EXEMPLOS_REGRAS } from '../lib/exemplosAnuncio'
import HostPriceField from '../components/common/HostPriceField'
import GreenCheck from '../components/common/GreenCheck'
import PropertyVideoField from '../components/common/PropertyVideoField'
import { removeVideo } from '../lib/propertyVideo'
import { newPhotoPath, photoFileError, PHOTO_ACCEPT } from '../lib/propertyPhoto'
import { buildPublicPropertyTitle, containsExternalContact } from '../lib/propertySafety'
import BookingOptionsField from '../components/host/BookingOptionsField'
import { bookingOptions } from '../lib/bookingPeriod'
import VisitConsentField from '../components/host/VisitConsentField'

const TYPES = [
  { id: 'pool', label: 'Piscina' }, { id: 'chacara', label: 'Chácara' },
]
const AMENITIES = ['Piscina','Banheiro','Área coberta','Wi-Fi','Estacionamento','Spa','Toalhas','Drinks','Vista mar','Jardim','Deck','Churrasqueira','Área gourmet','Som ambiente','Projetor','Câmeras de segurança']
const DAYS = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']
export default function NewProperty() {
  const { user } = useAuth()
  const { id } = useParams()
  const isEditing = Boolean(id)
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [images, setImages] = useState([])
  const [videoUrl, setVideoUrl] = useState(null)
  const [savedVideoUrl, setSavedVideoUrl] = useState(null)
  const [videoBusy, setVideoBusy] = useState(false)
  const [amenities, setAmenities] = useState([])
  const [availableDays, setAvailableDays] = useState([1,2,3,4,5,6,0])
  const [newAmenity, setNewAmenity] = useState('')
  const [visitConsent, setVisitConsent] = useState(false)
  const [form, setForm] = useState({
    type: 'pool', description: '', rules: '', checkin_instructions: '',
    city: '', neighborhood: '', address: '', landmark: '', map_url: '', state: 'AL', cep: '',
    price_per_day: '', max_capacity: '',
    hora_inicio: 8, hora_fim: 22, host_presence: 'host', max_booking_days: 1, allows_overnight: false,
  })

  useEffect(() => { if (isEditing) loadProperty() }, [id])

  async function loadProperty() {
    const { data } = await supabase.from('properties').select('*').eq('id', id).single()
    if (data) {
      setForm({ type: data.type, description: data.description || '', rules: data.rules || '', checkin_instructions: data.checkin_instructions || '', city: data.city, neighborhood: data.neighborhood || '', address: data.address || '', landmark: data.landmark || '', map_url: data.map_url || '', state: data.state || 'AL', cep: data.cep || '', price_per_day: data.price_per_day || data.price_per_hour, max_capacity: data.max_capacity, hora_inicio: data.hora_inicio ?? 8, hora_fim: data.hora_fim ?? 22, host_presence: data.host_presence || 'host', max_booking_days: data.max_booking_days || 1, allows_overnight: data.allows_overnight === true })
      setImages(data.images || [])
      setVideoUrl(data.video_url || null)
      setSavedVideoUrl(data.video_url || null)
      setAmenities((data.amenities || []).filter(a => a.localeCompare('Churrasco', 'pt-BR', { sensitivity: 'base' }) !== 0))
      setAvailableDays(data.available_days || [0,1,2,3,4,5,6])
    }
  }

  async function uploadImage(file) {
    if (!file) return
    if (images.length >= 10) { toast.error('Máximo 10 fotos!'); return }
    const invalid = photoFileError(file)
    if (invalid) { toast.error(invalid); return }
    setUploading(true)
    try {
      const path = newPhotoPath(user.id, file)
      const { error } = await supabase.storage.from('property-images').upload(path, file)
      if (error) throw error
      const { data: { publicUrl } } = supabase.storage.from('property-images').getPublicUrl(path)
      setImages(prev => [...prev, publicUrl])
      toast.success('Foto adicionada!')
    } catch {
      toast.error('Erro ao enviar foto')
    } finally { setUploading(false) }
  }

  function toggleAmenity(a) {
    setAmenities(prev => prev.includes(a) ? prev.filter(x => x !== a) : [...prev, a])
  }

  function addCustomAmenity() {
    const val = newAmenity.trim()
    if (!val) return
    if (val.localeCompare('Churrasco', 'pt-BR', { sensitivity: 'base' }) === 0) {
      toast.error('Use a opção "Churrasqueira".')
      setNewAmenity('')
      return
    }
    if (containsExternalContact(val)) {
      toast.error('Não coloque contato ou link nas comodidades.')
      return
    }
    // Evita duplicatas (case-insensitive)
    const exists = amenities.some(a => a.toLowerCase() === val.toLowerCase())
      || AMENITIES.some(a => a.toLowerCase() === val.toLowerCase())
    if (exists) {
      toast.error('Essa comodidade já foi adicionada.')
      setNewAmenity('')
      return
    }
    setAmenities(prev => [...prev, val])
    setNewAmenity('')
  }

  function removeAmenity(a) {
    setAmenities(prev => prev.filter(x => x !== a))
  }

  function toggleDay(d) {
    setAvailableDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d])
  }

  // Comodidades que o usuario digitou (nao estao na lista fixa)
  const customAmenities = amenities.filter(a => !AMENITIES.includes(a))

  async function handleSubmit(e) {
    e.preventDefault()
    const invalid = propertyFormError({ form, images, amenities, availableDays })
    if (invalid) { toast.error(invalid.message); return }
    if (!isEditing && !visitConsent) { toast.error('Para publicar, aceite a possível visita do PoolDay.'); return }
    setLoading(true)
    try {
      const { municipality_code: _municipalityCode, ...propertyForm } = form
      const payload = { ...propertyForm, ...bookingOptions(form), name: buildPublicPropertyTitle({ ...form, amenities }), images, amenities, available_days: availableDays, host_id: user.id, is_active: false, price_per_hour: null, max_capacity: Number(form.max_capacity), price_per_day: Number(form.price_per_day), hora_inicio: Number(form.hora_inicio), hora_fim: Number(form.hora_fim), video_url: videoUrl, map_url: form.map_url?.trim() || null }
      if (isEditing) {
        const { data, error } = await supabase.from('properties').update(payload).eq('id', id).eq('host_id', user.id).select('id').single()
        if (error) throw error
        if (!data) throw new Error('Espaço não atualizado')
        if (savedVideoUrl && savedVideoUrl !== videoUrl) removeVideo(supabase, savedVideoUrl)
        toast.success('Alterações enviadas para análise!')
      } else {
        const { error } = await supabase.from('properties').insert({ ...payload, visit_consent_at: new Date().toISOString() })
        if (error) throw error
        toast.success('Espaço enviado para análise!')
      }
      navigate('/anfitriao')
    } catch {
      toast.error('Erro ao salvar. Tente novamente.')
    } finally { setLoading(false) }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-6">
        <button onClick={() => navigate('/anfitriao')} className="flex items-center gap-2 text-gray-500 hover:text-gray-700 mb-5">
          <ChevronLeft size={20}/> Voltar
        </button>
        <h1 className="text-2xl font-bold text-gray-800 mb-6">{isEditing ? 'Editar Espaço' : 'Novo Espaço'}</h1>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Tipo */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <h2 className="font-bold text-gray-800 mb-3">Tipo de espaço *</h2>
            <div className="grid grid-cols-2 gap-2">
              {TYPES.map(t => (
                <button key={t.id} type="button" onClick={() => setForm({...form, type: t.id})}
                  className={`p-3 rounded-xl border-2 text-sm font-medium transition-all ${form.type === t.id ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Informações básicas */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
            <h2 className="font-bold text-gray-800">Informações básicas</h2>
            <CityField value={form} onChange={location => setForm(prev => ({ ...prev, ...location }))} required={!isEditing || !form.city} label="Cidade e estado do espaço" description="Cidade padronizada pelo IBGE para que seu espaço seja encontrado nas buscas." />
            <div>
              <label className="text-sm font-medium text-gray-600 mb-1 block">Bairro</label>
              <input className="input-field" placeholder="Ex: Centro" value={form.neighborhood} onChange={e => setForm({...form, neighborhood: e.target.value})} />
            </div>
            <div className="rounded-xl border border-primary-100 bg-primary-50 p-4">
              <p className="text-xs font-bold uppercase text-primary-600">Título criado pelo PoolDay</p>
              <p className="font-bold text-gray-900 mt-1">{buildPublicPropertyTitle({ ...form, amenities })}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <HostPriceField value={form.price_per_day} onChange={value => setForm(previous => ({ ...previous, price_per_day: value }))} />
              <div>
                <label className="text-sm font-medium text-gray-600 mb-1 block">Capacidade máx. *</label>
                <input className="input-field" type="number" min="1" placeholder="Ex: 20" value={form.max_capacity} onChange={e => setForm({...form, max_capacity: e.target.value})} required />
                <p className="text-xs text-gray-500 mt-1">Estime quantas pessoas cabem com conforto. Não precisa ser um número exato.</p>
              </div>
            </div>

          </div>

          {/* Fotos */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <h2 className="font-bold text-gray-800 mb-1">Fotos *</h2>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 my-3 text-xs text-amber-900"><b>Importante:</b> não envie foto ou vídeo com nome comercial, telefone, WhatsApp, @, QR Code, link ou marca-d’água.</div>
            <p className="text-xs text-gray-400 mb-3">Mínimo 1, máximo 10 fotos. Primeira foto é a capa.</p>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {images.map((img, i) => (
                <div key={i} className="relative aspect-square rounded-xl overflow-hidden">
                  <img src={img} alt="" className="w-full h-full object-cover"/>
                  <button type="button" onClick={() => setImages(prev => prev.filter((_, idx) => idx !== i))} className="absolute top-1 right-1 bg-white rounded-full p-0.5 shadow">
                    <X size={14} className="text-red-500"/>
                  </button>
                  {i === 0 && <div className="absolute bottom-1 left-1 bg-black/60 text-white text-xs px-2 py-0.5 rounded-full">Capa</div>}
                </div>
              ))}
              {images.length < 10 && (
                <label className="aspect-square rounded-xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center cursor-pointer hover:border-primary-400 hover:bg-primary-50 transition-all">
                  {uploading ? <div className="animate-spin w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full"/> : <><Upload size={20} className="text-gray-400 mb-1"/><span className="text-xs text-gray-400">Adicionar</span></>}
                  <input type="file" accept={PHOTO_ACCEPT} className="hidden" onChange={e => uploadImage(e.target.files[0])} disabled={uploading} />
                </label>
              )}
            </div>
          </div>

          {/* Vídeo */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <PropertyVideoField userId={user?.id} value={videoUrl} onChange={setVideoUrl} onBusy={setVideoBusy}/>
          </div>

          {/* Comodidades */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <h2 className="font-bold text-gray-800 mb-3">Comodidades</h2>
            <div className="flex flex-wrap gap-2 mb-3">
              {AMENITIES.map(a => (
                <button key={a} type="button" onClick={() => toggleAmenity(a)} aria-pressed={amenities.includes(a)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border-2 transition-all ${amenities.includes(a) ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                  {amenities.includes(a) && <GreenCheck/>}{a}
                </button>
              ))}
            </div>

            {/* Comodidades personalizadas adicionadas pelo usuario */}
            {customAmenities.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {customAmenities.map(a => (
                  <span key={a} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border-2 border-primary-500 bg-primary-50 text-primary-700">
                    <GreenCheck/>{a}
                    <button type="button" onClick={() => removeAmenity(a)} className="hover:bg-primary-100 rounded-full p-0.5 transition-colors" aria-label={`Remover ${a}`}>
                      <X size={14}/>
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <input
                className="input-field flex-1 text-sm py-2"
                placeholder="Outra comodidade... (ex: Piscina infantil)"
                value={newAmenity}
                onChange={e => setNewAmenity(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustomAmenity() } }}
              />
              <button type="button" onClick={addCustomAmenity} className="bg-primary-500 text-white px-3 rounded-xl hover:bg-primary-600 flex items-center justify-center">
                <Plus size={16}/>
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-2">Digite e aperte Enter ou clique no + para adicionar.</p>
          </div>

          {/* Disponibilidade */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <h2 className="font-bold text-gray-800 mb-3">Disponibilidade</h2>
            <label className="text-sm font-medium text-gray-600 mb-2 block">Dias que você atende</label>
            <p className="text-xs text-gray-500 mb-3">Verde: recebe reservas. Vermelho: fechado. Toque para mudar.</p>
            <div className="flex gap-2 flex-wrap">
              {DAYS.map((d, i) => (
                <button key={i} type="button" onClick={() => toggleDay(i)}
                  aria-pressed={availableDays.includes(i)} className={`px-4 py-2 rounded-xl text-sm font-medium border-2 transition-all ${availableDays.includes(i) ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-rose-300 bg-rose-50 text-rose-700'}`}>
                  {d}
                </button>
              ))}
            </div>

            <div className="mt-5 pt-5 border-t border-gray-100">
              <label className="text-sm font-medium text-gray-600 mb-2 block">Horário de funcionamento</label>
              <p className="text-xs text-gray-500 mb-2">A diária precisa oferecer pelo menos 7 horas. Ex.: 8h às 15h pode; 8h às 12h não.</p>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm text-gray-500">das</span>
                <select aria-label="Início da diária" value={form.hora_inicio} onChange={e => { const start = Number(e.target.value); setForm(previous => ({ ...previous, hora_inicio: start, hora_fim: Math.max(Number(previous.hora_fim), start + 7) })) }} className="input-field w-auto py-2">
                  {Array.from({length: 17}, (_, h) => <option key={h} value={h}>{String(h).padStart(2,'0')}h</option>)}
                </select>
                <span className="text-sm text-gray-500">às</span>
                <select aria-label="Fim da diária" value={form.hora_fim} onChange={e => setForm({...form, hora_fim: Number(e.target.value)})} className="input-field w-auto py-2">
                  {Array.from({length: 24}, (_, h) => h).filter(h => h >= Number(form.hora_inicio) + 7).map(h => <option key={h} value={h}>{String(h).padStart(2,'0')}h</option>)}
                </select>
              </div>
            </div>

            <p className="text-xs text-gray-400 mt-3">O cliente reserva a diária inteira dentro desse horário. Não há seleção de quantidade de horas.</p>
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <BookingOptionsField form={form} onChange={options => setForm(previous => ({ ...previous, ...options }))} availableDays={availableDays}/>
          </div>

          {/* Descrição */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
            <h2 className="font-bold text-gray-800">Descrição e Regras</h2>
            <div>
              <label className="text-sm font-medium text-gray-600 mb-1 block">Descrição do espaço</label>
              <textarea aria-label="Descrição do espaço" className="input-field resize-y" rows={4} placeholder="Conte como é o espaço e para que ele é bom." value={form.description} onChange={e => setForm({...form, description: e.target.value})} />
              <ExemplosTexto exemplos={EXEMPLOS_DESCRICAO} value={form.description} onChange={description => setForm(previous => ({ ...previous, description }))}/>
              <p className="text-xs text-gray-400 mt-1">Não coloque contato aqui (Instagram, telefone, link). Use o chat do PoolDay após o pagamento da reserva.</p>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-600 mb-1 block">Regras da casa</label>
              <textarea aria-label="Regras da casa" className="input-field resize-y" rows={4} placeholder="Escreva suas regras ou escolha abaixo." value={form.rules} onChange={e => setForm({...form, rules: e.target.value})} />
              <ExemplosTexto exemplos={EXEMPLOS_REGRAS} value={form.rules} onChange={rules => setForm(previous => ({ ...previous, rules }))}/>
            </div>
            <ArrivalFields form={form} update={(field, value) => setForm(previous => ({ ...previous, [field]: value }))}/>
          </div>

          <p className="text-sm text-gray-500">{isEditing ? 'Ao salvar, o anúncio volta para análise e fica oculto até a nova aprovação. Reservas já realizadas não são canceladas.' : 'Seu anúncio será analisado pela equipe PoolDay antes de aparecer nas buscas.'}</p>
          {!isEditing && <VisitConsentField checked={visitConsent} onChange={setVisitConsent}/>}
          <button type="submit" disabled={loading || uploading || videoBusy} className="btn-primary w-full py-4 text-base">
            {loading ? 'Enviando...' : (isEditing ? 'Salvar e enviar para análise' : 'Enviar espaço para análise')}
          </button>
        </form>
      </div>
    </div>
  )
}

