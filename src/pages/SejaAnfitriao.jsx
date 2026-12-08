import { forwardRef, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Waves, Trees, Percent, SlidersHorizontal, Wallet, CalendarCheck, MapPinOff, BadgeCheck,
  UserPlus, Camera, CalendarDays, Link2, CheckCircle2, MapPin, Users, Search, MessageCircle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { saveHostSignupPrefill } from '../lib/hostLanding'
import { trackHostLead } from '../lib/tiktokPixel'
import { readReferralCode } from '../lib/referral'
import CidadeBusca from '../components/common/CidadeBusca'

/* ════════════════════════════════════════════════════════════════
   SEJA ANFITRIÃO (rota: /seja-anfitriao) — página dos anúncios.
   Tudo aqui segue as regras atuais do site (dez/2026):
   - 0% de taxa nas 3 primeiras reservas do anfitrião; depois, 15% da diária.
   - O cliente paga só a diária anunciada, o valor total, na hora de reservar.
   - O dinheiro cai na conta Mercado Pago do anfitrião, com a taxa já descontada.
   - Reserva paga não é cancelada.
   - Endereço exato só depois do pagamento.
   - Depois do primeiro espaço, o anfitrião envia os documentos pelo próprio site.
   Fotos: as da pasta /espacos (fotos reais do dono do PoolDay).
   ════════════════════════════════════════════════════════════════ */

const WHATSAPP = '5582996987838'

// Conversões do Google Ads. Enquanto o label estiver vazio, não faz nada.
const GOOGLE_ADS = {
  id: 'AW-354460391',
  label_formulario: 'vANTCNyItdocEOfFgqkB',
  label_criar_conta: '',
}
function dispararConversao(label) {
  try {
    if (typeof window !== 'undefined' && window.gtag && GOOGLE_ADS.id && label) {
      window.gtag('event', 'conversion', { send_to: `${GOOGLE_ADS.id}/${label}` })
    }
  } catch { /* nunca deixa a medição quebrar a página */ }
}

// Só os tipos que o site aceita hoje.
const TIPOS = [
  { id: 'Piscina', icon: Waves },
  { id: 'Chácara', icon: Trees },
]
const WHATSAPP_AJUDA = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Oi! Vi a página Seja Anfitrião do PoolDay e quero ajuda para cadastrar meu espaço.')}`

const maskWhats = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

export default function SejaAnfitriao() {
  const [form, setForm] = useState({ nome: '', whatsapp: '', cidade: '', tipo: 'Piscina', consentimento: false })
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const formRef = useRef(null)
  const passosRef = useRef(null)
  const scrollTo = (ref) => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const handleSubmit = async () => {
    const nome = form.nome.trim()
    const whatsDigits = form.whatsapp.replace(/\D/g, '')
    if (nome.length < 2) return toast.error('Digite seu nome')
    if (whatsDigits.length < 10) return toast.error('Digite um WhatsApp válido com DDD')
    if (!form.consentimento) return toast.error('Marque a caixinha para podermos falar com você pelo WhatsApp.')

    setEnviando(true)
    try {
      const lead = {
        nome,
        whatsapp: whatsDigits,
        cidade: form.cidade.trim() || null,
        tipo_espaco: form.tipo,
        origem: 'landing_seja_anfitriao',
        consentimento_em: new Date().toISOString(),
      }
      const codigoIndicacao = readReferralCode()
      let { error } = await supabase.from('leads_anfitriao').insert(codigoIndicacao ? { ...lead, codigo_indicacao: codigoIndicacao } : lead)
      // O contato nunca se perde por causa do código de indicação.
      if (error && codigoIndicacao) ({ error } = await supabase.from('leads_anfitriao').insert(lead))
      if (error) throw error

      try {
        saveHostSignupPrefill(window.sessionStorage, { name: nome, phone: whatsDigits, city: form.cidade, propertyType: form.tipo })
      } catch { /* o cadastro continua mesmo se o navegador bloquear o armazenamento */ }

      dispararConversao(GOOGLE_ADS.label_formulario)
      trackHostLead()
      setEnviado(true)
      toast.success('Recebido! Agora é só criar sua conta.')
      setTimeout(() => scrollTo(passosRef), 120)
    } catch (e) {
      console.error(e)
      toast.error('Não deu pra enviar agora. Tente de novo em instantes.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* Barra superior enxuta */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-gray-100">
        <div className="max-w-5xl mx-auto px-5 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <Waves className="text-primary-500" size={26} />
            <span className="text-xl font-bold text-gray-800 tracking-tight">PoolDay</span>
          </Link>
          <button onClick={() => scrollTo(formRef)} className="text-sm font-semibold text-primary-600 hover:text-primary-700">
            Começar grátis
          </button>
        </div>
      </header>

      {/* Topo: texto + celular com fotos reais */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary-600 via-primary-500 to-blue-400 text-white">
        <div className="hero-luz absolute -top-24 -right-16 w-96 h-96 bg-white/15 rounded-full blur-3xl pointer-events-none" />
        <div className="relative max-w-5xl mx-auto px-5 pt-10 pb-14 md:pt-16 md:pb-20 grid md:grid-cols-[1.15fr_1fr] gap-10 items-center">
          <div className="text-center md:text-left">
            <span className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur px-3.5 py-1.5 rounded-full text-sm font-semibold">
              <Percent size={15} /> 0% de taxa nas suas 3 primeiras reservas
            </span>
            <h1 className="mt-4 text-3xl md:text-5xl font-extrabold leading-tight">
              Ganhe dinheiro alugando sua <span className="text-orange-300">piscina ou chácara</span> por diária
            </h1>
            <p className="mt-4 text-lg text-white/90 max-w-xl mx-auto md:mx-0">
              Cadastro grátis e sem mensalidade. Você escolhe o preço e os dias, e o dinheiro cai direto na sua conta do Mercado Pago.
            </p>
            <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center md:justify-start">
              <button
                onClick={() => scrollTo(formRef)}
                className="bg-orange-500 hover:bg-orange-600 text-white font-bold text-lg py-4 px-7 rounded-2xl shadow-lg transition-all active:scale-[0.97]"
              >
                Cadastrar meu espaço grátis
              </button>
              <a href={WHATSAPP_AJUDA} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 bg-white/15 hover:bg-white/25 text-white font-semibold text-lg py-4 px-7 rounded-2xl transition-all">
                <MessageCircle size={20} /> Ajuda no WhatsApp
              </a>
            </div>
          </div>
          <CelularAnuncio />
        </div>
        <svg viewBox="0 0 1440 60" className="block w-full text-white" preserveAspectRatio="none" aria-hidden="true">
          <path fill="currentColor" d="M0,32 C240,64 480,0 720,16 C960,32 1200,64 1440,32 L1440,60 L0,60 Z" />
        </svg>
      </section>

      {/* Regras atuais, sem letra miúda */}
      <section className="max-w-5xl mx-auto px-5 py-12 md:py-16">
        <h2 className="text-center text-2xl md:text-3xl font-extrabold">Como funciona para você</h2>
        <p className="text-center text-gray-500 mt-2">As regras são estas, sem letra miúda.</p>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Regra icon={Percent} titulo="0% nas 3 primeiras reservas"
            texto="Depois, o PoolDay fica com 15% da diária. Não tem mensalidade nem taxa para anunciar." />
          <Regra icon={SlidersHorizontal} titulo="Você decide tudo"
            texto="Preço da diária, dias, horário e regras do espaço. Bloqueou um dia? Ninguém reserva." />
          <Regra icon={Wallet} titulo="Dinheiro direto no Mercado Pago"
            texto="O cliente paga a diária inteira na hora de reservar. O valor cai na sua conta, já com a taxa descontada." />
          <Regra icon={CalendarCheck} titulo="Reserva paga é garantida"
            texto="Reserva paga não é cancelada. Você não perde o dia por desistência de última hora." />
          <Regra icon={MapPinOff} titulo="Endereço protegido"
            texto="O endereço exato só aparece para o cliente depois que ele paga." />
          <Regra icon={BadgeCheck} titulo="Perfil verificado"
            texto="Depois do primeiro espaço, você envia RG ou CNH e uma selfie pelo site. Só a equipe do PoolDay vê." />
        </div>
      </section>

      {/* Fotos reais */}
      <section className="bg-primary-50/50 py-12 md:py-16">
        <div className="max-w-5xl mx-auto px-5">
          <h2 className="text-center text-2xl md:text-3xl font-extrabold">Espaços como o seu</h2>
          <p className="text-center text-gray-500 mt-2">Boas fotos fazem o cliente escolher o seu espaço.</p>
          <div className="mt-8 grid grid-cols-2 md:grid-cols-4 gap-3">
            {['piscina-cascata', 'chacara-quiosques', 'piscina-guarda-sol', 'chacara-parquinho'].map((foto, i) => (
              <div key={foto} className={`relative overflow-hidden rounded-2xl bg-gray-100 ${i === 0 ? 'col-span-2 row-span-2 aspect-square md:aspect-auto' : 'aspect-[4/3]'}`}>
                <img src={`/espacos/${foto}.jpg`} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
              </div>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-gray-400">Fotos ilustrativas</p>
        </div>
      </section>

      <div className="bg-orange-50 border-y border-orange-100 px-4 py-3 text-center text-sm text-orange-900">
        Conhece outro dono de piscina ou chácara? Ganhe R$ 30 quando o espaço dele for aprovado. <Link to="/indique" className="font-semibold underline">Saiba como</Link>
      </div>

      {/* Formulário */}
      <section ref={formRef} className="scroll-mt-16 max-w-xl mx-auto px-5 py-12 md:py-16">
        {!enviado ? (
          <>
            <div className="text-center mb-6">
              <h2 className="text-2xl md:text-3xl font-extrabold">Comece em 1 minuto</h2>
              <p className="mt-2 text-gray-500">Depois é só criar sua conta. Seu nome e WhatsApp já vão preenchidos.</p>
            </div>

            <form className="bg-white rounded-3xl border border-gray-100 shadow-md p-5 md:p-7 space-y-4" onSubmit={(event) => { event.preventDefault(); handleSubmit() }}>
              <div>
                <span id="lead-tipo" className="text-sm font-semibold text-gray-700 block mb-1.5">O que você quer alugar?</span>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="lead-tipo">
                  {TIPOS.map(({ id, icon: Icone }) => {
                    const ativo = form.tipo === id
                    return (
                      <button key={id} type="button" role="radio" aria-checked={ativo} onClick={() => setForm({ ...form, tipo: id })}
                        className={`flex items-center justify-center gap-2 h-12 rounded-2xl border-2 font-semibold transition-colors ${ativo ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-700 hover:border-primary-300'}`}>
                        <Icone size={20} className={ativo ? 'text-primary-600' : 'text-gray-500'} /> {id}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div>
                <label htmlFor="lead-nome" className="text-sm font-semibold text-gray-700 block mb-1">Seu nome</label>
                <input id="lead-nome" className="input-field text-base" autoComplete="name" placeholder="Como podemos te chamar?"
                  value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required />
              </div>
              <div>
                <label htmlFor="lead-whatsapp" className="text-sm font-semibold text-gray-700 block mb-1">WhatsApp</label>
                <input id="lead-whatsapp" className="input-field text-base" type="tel" inputMode="numeric" autoComplete="tel" placeholder="(82) 99999-9999"
                  value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: maskWhats(e.target.value) })} required />
              </div>
              <div>
                <label htmlFor="lead-cidade" className="text-sm font-semibold text-gray-700 block mb-1">Cidade do espaço</label>
                <CidadeBusca id="lead-cidade" texto={form.cidade} onTexto={(t) => setForm(f => ({ ...f, cidade: t }))}
                  onEscolher={(c) => setForm(f => ({ ...f, cidade: `${c.nome}, ${c.uf}` }))} inputClassName="input-field text-base" placeholder="Comece a digitar. Ex.: Maceió" />
              </div>

              <label className="flex items-start gap-3 text-xs text-gray-600 leading-relaxed cursor-pointer">
                <input type="checkbox" className="mt-0.5 w-4 h-4 accent-primary-500 shrink-0" checked={form.consentimento}
                  onChange={(e) => setForm({ ...form, consentimento: e.target.checked })} />
                <span>Aceito receber contato do PoolDay pelo WhatsApp sobre o cadastro do meu espaço. Li a <Link to="/privacidade" className="text-primary-600 underline">Política de Privacidade</Link>.</span>
              </label>

              <button type="submit" disabled={enviando}
                className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold text-lg py-4 rounded-2xl transition-all active:scale-[0.98] disabled:opacity-60">
                {enviando ? 'Enviando...' : 'Continuar'}
              </button>
              <p className="text-center text-xs text-gray-400">Grátis e sem mensalidade. Sem spam.</p>
            </form>
          </>
        ) : (
          <PassoAPasso ref={passosRef} nome={form.nome} />
        )}
      </section>

      <footer className="border-t border-gray-100 py-8 text-center text-sm text-gray-400">
        <Link to="/" className="inline-flex items-center gap-2">
          <Waves className="text-primary-500" size={20} />
          <span className="font-bold text-gray-700">PoolDay</span>
        </Link>
        <p className="mt-2">Piscinas e chácaras por diária.</p>
        <p className="mt-1"><Link to="/termos" className="underline">Termos de uso</Link></p>
      </footer>
    </div>
  )
}

function Regra({ icon: Icone, titulo, texto }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm flex gap-4">
      <span className="w-11 h-11 shrink-0 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><Icone size={22} /></span>
      <div>
        <h3 className="font-bold text-gray-900">{titulo}</h3>
        <p className="mt-1 text-sm text-gray-600 leading-relaxed">{texto}</p>
      </div>
    </div>
  )
}

/* Celular mostrando a busca do PoolDay com as fotos reais dos espaços. */
function CelularAnuncio() {
  const cards = [
    { nome: 'Chácara com quiosques e piscina', foto: 'chacara-quiosques', pessoas: 40 },
    { nome: 'Piscina com cascata e vista', foto: 'piscina-cascata', pessoas: 10 },
  ]
  return (
    <figure className="mx-auto" aria-label="Exemplo de como os espaços aparecem no PoolDay">
      <div className="relative rounded-[2.4rem] bg-gray-900 p-2.5 shadow-2xl w-[250px]">
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-20 h-5 bg-gray-900 rounded-b-2xl z-10" />
        <div className="rounded-[1.9rem] overflow-hidden bg-white h-[480px] text-left">
          <div className="bg-gradient-to-br from-primary-600 to-blue-400 px-3 pt-8 pb-3">
            <div className="flex items-center gap-1 text-white text-xs font-bold"><Waves size={14} /> PoolDay</div>
            <div className="mt-2.5 bg-white rounded-xl px-2.5 py-2 flex items-center gap-2 text-[11px] text-gray-700">
              <MapPin size={13} className="text-primary-500" /> Maceió, Alagoas
              <Search size={13} className="ml-auto text-primary-500" />
            </div>
          </div>
          <div className="p-3 space-y-3">
            {cards.map(c => (
              <div key={c.foto}>
                <div className="relative h-[130px] rounded-xl overflow-hidden bg-gray-100">
                  <img src={`/espacos/${c.foto}.jpg`} alt="" className="absolute inset-0 w-full h-full object-cover" />
                </div>
                <p className="mt-1.5 text-[12px] font-bold text-gray-900 truncate">{c.nome}</p>
                <p className="text-[10px] text-gray-500 flex items-center gap-1"><Users size={10} /> Até {c.pessoas} pessoas · Maceió</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-white/70">Exemplo com fotos ilustrativas</figcaption>
    </figure>
  )
}

const CADASTRO_PASSOS = [
  { icon: UserPlus, titulo: 'Crie sua conta', texto: 'E-mail e senha. Seu nome e WhatsApp já vão preenchidos.' },
  { icon: Camera, titulo: 'Cadastre o espaço', texto: 'Tipo, cidade e fotos. Não coloque telefone nem @ nas fotos.' },
  { icon: CalendarDays, titulo: 'Preço e dias', texto: 'Escolha o valor da diária e os dias em que quer receber clientes.' },
  { icon: Link2, titulo: 'Conecte o Mercado Pago', texto: 'É por lá que o dinheiro das reservas cai na sua conta.' },
]

const PassoAPasso = forwardRef(function PassoAPasso({ nome }, ref) {
  return (
    <div ref={ref} className="scroll-mt-16 text-center">
      <CheckCircle2 size={56} className="mx-auto text-emerald-500" />
      <h2 className="mt-3 text-2xl md:text-3xl font-extrabold">
        {nome ? `Boa, ${nome.split(' ')[0]}!` : 'Boa!'} Agora falta pouco
      </h2>
      <p className="mt-2 text-gray-500 max-w-md mx-auto">Crie sua conta e siga estes passos:</p>

      <ol className="mt-6 space-y-3 text-left">
        {CADASTRO_PASSOS.map(({ icon: Icone, titulo, texto }, i) => (
          <li key={titulo} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm flex gap-3">
            <span className="w-10 h-10 shrink-0 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><Icone size={20} /></span>
            <div>
              <p className="font-bold text-gray-800"><span className="text-primary-600">{i + 1}.</span> {titulo}</p>
              <p className="mt-0.5 text-sm text-gray-500">{texto}</p>
            </div>
          </li>
        ))}
      </ol>

      <Link
        to="/cadastro?role=host&origem=seja-anfitriao"
        onClick={() => dispararConversao(GOOGLE_ADS.label_criar_conta)}
        className="mt-6 block w-full bg-orange-500 hover:bg-orange-600 text-white font-bold text-lg py-4 rounded-2xl transition-all active:scale-[0.98]"
      >
        Criar minha conta
      </Link>
      <a
        href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Oi! Preenchi o formulário do PoolDay e queria uma ajuda pra cadastrar meu espaço.')}`}
        target="_blank" rel="noopener noreferrer"
        className="mt-4 inline-block text-sm text-gray-500 hover:text-primary-600"
      >
        Prefere ajuda? <b className="underline">Fale com a equipe no WhatsApp</b>
      </a>
    </div>
  )
})
