import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Gift, Link2, Send, BadgeCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { SITE_URL } from '../lib/site'
import { referralLink } from '../lib/referral'
import { maskWhats, PRAZO_PIX_DIAS, reais } from '../lib/referralProgram'
import { trackEvent } from '../lib/visitTracking'
import useReferralProgram from '../components/referral/useReferralProgram'
import ReferralShare from '../components/referral/ReferralShare'

const ERROS = {
  NOME_INVALIDO: 'Informe seu nome.',
  WHATSAPP_INVALIDO: 'Informe um WhatsApp válido com DDD.',
  EMAIL_INVALIDO: 'Confira o e-mail.',
  VAGAS_ENCERRADAS: 'As vagas do programa acabaram. Não é possível gerar links novos.',
  LINK_BLOQUEADO: 'Este link foi bloqueado pela equipe PoolDay. Fale com o suporte.',
  CONTA_SUSPENSA: 'Sua conta está em análise. Fale com o suporte PoolDay.',
  TENTE_MAIS_TARDE: 'Muita gente pedindo link agora. Tente de novo em alguns minutos.',
}

// O link fica guardado neste aparelho: quem volta à página vê o mesmo link sem preencher de novo.
const GUARDADO = 'poolday_meu_link'
const lerGuardado = () => { try { return JSON.parse(localStorage.getItem(GUARDADO) || 'null') } catch { return null } }

const PASSOS = [
  { icon: Link2, texto: 'Pegue seu link aqui embaixo.' },
  { icon: Send, texto: 'Mande para quem tem piscina ou chácara.' },
  { icon: BadgeCheck, texto: 'O espaço dele foi aprovado? Você recebe no Pix.' },
]

export default function Indique() {
  const { user, profile } = useAuth()
  const programa = useReferralProgram()
  const [params] = useSearchParams()
  const [meu, setMeu] = useState(lerGuardado)
  const [form, setForm] = useState({ nome: '', whatsapp: '', email: '' })
  const [salvando, setSalvando] = useState(false)
  const [recuperar, setRecuperar] = useState(false)
  const [agora, setAgora] = useState(false)
  const [whatsRecuperar, setWhatsRecuperar] = useState('')
  const linkRef = useRef(null)
  const valor = programa.valor_centavos

  useEffect(() => { trackEvent('indique-visita') }, [])
  useEffect(() => {
    if (!user) return
    setForm(atual => ({ nome: atual.nome || profile?.name || '', whatsapp: atual.whatsapp || maskWhats(profile?.phone || ''), email: atual.email || user.email || '' }))
    supabase.from('indicadores').select('codigo,nome').eq('user_id', user.id).maybeSingle().then(({ data }) => { if (data) setMeu(data) })
  }, [user, profile?.name, profile?.phone])

  async function pegar(event) {
    event.preventDefault()
    setSalvando(true)
    const { data, error } = await supabase.rpc('pegar_link_indicacao', {
      p_nome: form.nome, p_whatsapp: form.whatsapp, p_email: form.email,
      p_utm_source: params.get('utm_source'), p_utm_medium: params.get('utm_medium'), p_utm_campaign: params.get('utm_campaign'),
    })
    setSalvando(false)
    if (error) return toast.error(ERROS[Object.keys(ERROS).find(code => error.message?.includes(code))] || 'Não foi possível gerar o link. Tente novamente.')
    const novo = Array.isArray(data) ? data[0] : data
    if (!novo?.codigo) return toast.error('Não foi possível gerar o link. Tente novamente.')
    trackEvent('indique-link-gerado')
    guardar(novo)
  }

  function guardar(novo) {
    try { localStorage.setItem(GUARDADO, JSON.stringify(novo)) } catch { /* navegador sem armazenamento */ }
    setMeu(novo)
    setAgora(true)
    setTimeout(() => linkRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
  }

  async function buscarMeuLink(event) {
    event.preventDefault()
    setSalvando(true)
    const { data, error } = await supabase.rpc('recuperar_link_indicacao', { p_whatsapp: whatsRecuperar })
    setSalvando(false)
    if (error) return toast.error('Não foi possível buscar agora. Tente novamente.')
    if (!data) return toast.error('Não achamos link com esse WhatsApp. Confira o número ou pegue um link novo.')
    guardar({ codigo: data, nome: '' })
    toast.success('Achamos o seu link!')
  }

  const encerrado = programa.encerrado
  return <div className="bg-[#f6f9fc] pb-16"><div className="max-w-lg mx-auto px-4 py-8 sm:py-12 space-y-5">
    <header className="text-center">
      <span className="inline-flex w-14 h-14 rounded-2xl bg-orange-100 text-orange-600 items-center justify-center"><Gift size={28}/></span>
      <h1 className="font-extrabold text-3xl text-gray-900 mt-4 leading-tight">Indique e ganhe {reais(valor)} no Pix</h1>
      <p className="text-gray-600 mt-2">Conhece alguém que tem piscina ou chácara? Mande seu link. Quando o espaço dele for aprovado no PoolDay, você ganha.</p>
      {!encerrado && <p className="mt-2 text-sm font-semibold text-orange-700">Restam {programa.vagas_restantes} vagas</p>}
    </header>

    <ol className="bg-white border border-gray-100 rounded-3xl p-5 space-y-3">
      {PASSOS.map(({ icon: Icone, texto }, i) => <li key={texto} className="flex items-center gap-3">
        <span className="w-10 h-10 shrink-0 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><Icone size={20}/></span>
        <span className="text-gray-800"><b className="text-primary-600">{i + 1}.</b> {texto}</span>
      </li>)}
    </ol>

    {meu ? <section ref={linkRef} className="scroll-mt-24 bg-white rounded-3xl p-5 border-2 border-emerald-300 shadow-lg shadow-emerald-100">
      <h2 className="font-bold text-lg flex items-center gap-2"><BadgeCheck size={22} className="text-emerald-500 shrink-0"/>{agora ? `Pronto${meu.nome ? `, ${meu.nome.split(' ')[0]}` : ''}! Este é o seu link` : 'Você já pegou seu link'}</h2>
      <p className="text-sm text-gray-600 mt-1 mb-3">{agora ? 'Ele fica salvo aqui. Mande para quantas pessoas quiser.' : 'É só copiar e mandar de novo. Não precisa preencher nada.'}</p>
      <ReferralShare link={referralLink(SITE_URL, meu.codigo)} codigo={meu.codigo}/>
      {user && <Link to="/indique/painel" className="inline-block mt-4 text-sm font-semibold text-primary-600">Acompanhar minhas indicações</Link>}
      {!user && <button type="button" onClick={() => { try { localStorage.removeItem(GUARDADO) } catch { /* ignore */ } setMeu(null) }} className="block mt-4 text-xs text-gray-400 underline underline-offset-2">Não é você? Usar outro WhatsApp</button>}
    </section> : recuperar ? <form onSubmit={buscarMeuLink} className="bg-white border border-gray-100 rounded-3xl p-5 space-y-3">
      <h2 className="font-bold text-lg">Recuperar meu link</h2>
      <p className="text-sm text-gray-600">Digite o WhatsApp que você usou quando pegou o link.</p>
      <input className="input-field font-normal text-base" type="tel" inputMode="numeric" autoComplete="tel" aria-label="WhatsApp" placeholder="(82) 99999-9999" value={whatsRecuperar} onChange={e => setWhatsRecuperar(maskWhats(e.target.value))} required/>
      <button disabled={salvando} className="btn-primary w-full py-3.5 text-base font-bold disabled:opacity-60">{salvando ? 'Buscando...' : 'Ver meu link'}</button>
      <button type="button" onClick={() => setRecuperar(false)} className="block mx-auto text-sm text-gray-500 underline underline-offset-2">Ainda não tenho link</button>
    </form> : encerrado ? <p className="bg-white rounded-3xl p-5 text-center text-gray-700">As vagas acabaram, então não é possível gerar links novos.</p>
    : <form onSubmit={pegar} className="bg-white border border-gray-100 rounded-3xl p-5 space-y-3">
      <h2 className="font-bold text-lg">Pegue seu link</h2>
      <label className="block text-sm font-semibold text-gray-700">Seu nome<input className="input-field mt-1 font-normal text-base" autoComplete="name" value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} required minLength={2} maxLength={80}/></label>
      <label className="block text-sm font-semibold text-gray-700">WhatsApp<input className="input-field mt-1 font-normal text-base" type="tel" inputMode="numeric" autoComplete="tel" placeholder="(82) 99999-9999" value={form.whatsapp} onChange={e => setForm(f => ({ ...f, whatsapp: maskWhats(e.target.value) }))} required/></label>
      <label className="block text-sm font-semibold text-gray-700">E-mail<input className="input-field mt-1 font-normal text-base" type="email" autoComplete="email" placeholder="voce@email.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required maxLength={120}/></label>
      <button disabled={salvando} className="btn-primary w-full py-3.5 text-base font-bold disabled:opacity-60">{salvando ? 'Gerando...' : 'Pegar meu link'}</button>
      <p className="text-xs text-gray-500 text-center">Não precisa criar conta. Vamos chamar você no WhatsApp para combinar o Pix.</p>
      <button type="button" onClick={() => setRecuperar(true)} className="block mx-auto text-sm font-semibold text-primary-600 underline underline-offset-2">Já pegou seu link antes? Recuperar pelo WhatsApp</button>
    </form>}

    <p className="text-center text-xs text-gray-500">
      Você recebe em até {PRAZO_PIX_DIAS} dias depois que o espaço for aprovado. Não vale indicar a si mesmo.{' '}
      <Link to="/indique/regras" className="font-semibold text-primary-600 underline underline-offset-2">Ver regras</Link>
    </p>
  </div></div>
}
