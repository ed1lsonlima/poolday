import { forwardRef, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Waves, Trees, CalendarDays, Link2, CheckCircle2, Search, MessageCircle, UserPlus, Camera,
  LayoutDashboard, ShieldCheck, Check, ArrowRight, SlidersHorizontal, Receipt,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { saveHostSignupPrefill } from '../lib/hostLanding'
import { trackHostLead } from '../lib/tiktokPixel'
import { readReferralCode } from '../lib/referral'
import CidadeBusca from '../components/common/CidadeBusca'

/* ════════════════════════════════════════════════════════════════
   SEJA ANFITRIÃO (rota: /seja-anfitriao) — página dos anúncios.
   Foco: organização. O dono já ganha com o espaço; o PoolDay dá a ele
   uma página própria, agenda em dia e para de ter que responder as
   mesmas perguntas no Instagram (tem vaga? tem banheiro? churrasqueira?).
   Regras atuais (dez/2026), citadas sem exagero:
   - Anunciar é grátis, sem mensalidade. 0% de taxa nas 3 primeiras
     reservas; depois, 7% da diária.
   - O cliente paga a diária + 8% de taxa pelo site; reserva paga não é cancelada.
   - Endereço exato só depois do pagamento.
   Imagens em /anfitriao: capturas da página real de espaço do PoolDay
   (/espaco/exemplo, só no ambiente local) com fotos ilustrativas.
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

// As perguntas que o dono responde todo dia no Instagram, e onde a página já responde.
const PERGUNTAS = [
  { p: 'Tem vaga no sábado?', r: 'Agenda com os dias livres' },
  { p: 'Tem banheiro?', r: 'Lista de comodidades' },
  { p: 'Tem churrasqueira?', r: 'Lista de comodidades' },
  { p: 'Quanto é a diária?', r: 'Preço na página' },
  { p: 'Cabe quantas pessoas?', r: 'Limite de pessoas' },
  { p: 'Pode levar som?', r: 'Regras da casa' },
]

const VANTAGENS = [
  { icon: Link2, titulo: 'Uma página só do seu espaço', texto: 'Fotos, comodidades, regras, preço e agenda num link. Coloque na bio do Instagram e mande no WhatsApp.' },
  { icon: Search, titulo: 'Gente procurando', texto: 'Quem busca piscina ou chácara por diária em Maceió e em outras cidades encontra o seu espaço no PoolDay.' },
  { icon: CalendarDays, titulo: 'Agenda sempre em dia', texto: 'Você marca os dias em que recebe. Dia reservado sai da agenda sozinho. Nada de reservar o mesmo dia duas vezes.' },
  { icon: LayoutDashboard, titulo: 'Tudo num lugar só', texto: 'Reservas, pagamentos e conversas com clientes ficam no seu painel, e não espalhados em prints e anotações.' },
  { icon: ShieldCheck, titulo: 'Reserva paga e garantida', texto: 'O cliente paga a diária pelo site para reservar. Reserva paga não é cancelada, e o endereço só aparece depois do pagamento.' },
  { icon: SlidersHorizontal, titulo: 'Você decide tudo', texto: 'Preço da diária, dias, horário, limite de pessoas e regras da casa. Você também escolhe se aceita mais de um dia e se o cliente pode dormir. Quer usar o espaço num dia? É só bloquear.' },
]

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
        <div className="max-w-6xl mx-auto px-5 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <Waves className="text-primary-500" size={26} />
            <span className="text-xl font-bold text-gray-800 tracking-tight">PoolDay</span>
          </Link>
          <button onClick={() => scrollTo(formRef)} className="text-sm font-semibold text-primary-600 hover:text-primary-700">
            Cadastrar grátis
          </button>
        </div>
      </header>

      {/* Topo: a proposta + a página real de um espaço */}
      <section className="relative overflow-hidden bg-gradient-to-b from-primary-50 via-white to-white">
        <div className="absolute -top-32 -right-24 w-[28rem] h-[28rem] rounded-full bg-primary-200/40 blur-3xl pointer-events-none" />
        <div className="absolute top-40 -left-32 w-80 h-80 rounded-full bg-orange-100/60 blur-3xl pointer-events-none" />
        <div className="relative max-w-6xl mx-auto px-5 pt-10 pb-14 md:pt-16 md:pb-20 grid md:grid-cols-[1.1fr_1fr] gap-10 md:gap-6 items-center">
          <div className="text-center md:text-left">
            <span className="inline-flex items-center gap-1.5 bg-white border border-primary-100 text-primary-700 px-3.5 py-1.5 rounded-full text-sm font-semibold shadow-sm">
              <Waves size={15} /> Para donos de piscina e chácara em Alagoas
            </span>
            <h1 className="mt-5 text-[2rem] leading-[1.15] md:text-5xl md:leading-[1.1] font-extrabold tracking-tight text-gray-900">
              Seu espaço organizado, com <span className="text-primary-600">página própria</span> e agenda em dia
            </h1>
            <p className="mt-5 text-lg text-gray-600 max-w-xl mx-auto md:mx-0 leading-relaxed">
              Fotos, comodidades, regras, preço e os dias livres num link só. O cliente vê tudo sozinho, e você para de responder as mesmas perguntas no Instagram.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center md:justify-start">
              <button
                onClick={() => scrollTo(formRef)}
                className="inline-flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-bold text-lg py-4 px-7 rounded-2xl shadow-lg shadow-orange-500/25 transition-all active:scale-[0.97]"
              >
                Cadastrar meu espaço <ArrowRight size={20} />
              </button>
              <a href={WHATSAPP_AJUDA} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 bg-white border border-gray-200 hover:border-primary-300 text-gray-700 font-semibold text-lg py-4 px-7 rounded-2xl transition-all">
                <MessageCircle size={20} className="text-emerald-500" /> Tirar dúvida
              </a>
            </div>
            <p className="mt-4 text-sm text-gray-500">Grátis para anunciar. Sem mensalidade. <Link to="/anunciar-piscina-maceio" className="underline">Seu espaço é em Maceió? Veja o que preparar</Link></p>
          </div>

          <Celular src="/anfitriao/pagina-espaco.jpg" alt="Página de um espaço no PoolDay, com fotos, comodidades e regras" />
        </div>
      </section>

      {/* As perguntas de sempre */}
      <section className="max-w-6xl mx-auto px-5 py-14 md:py-20">
        <div className="grid md:grid-cols-2 gap-10 md:gap-14 items-center">
          <div>
            <h2 className="text-2xl md:text-4xl font-extrabold tracking-tight">Chega de responder a mesma coisa o dia todo</h2>
            <p className="mt-3 text-gray-600 text-lg leading-relaxed">
              Cada pergunta que chega no direct já está respondida na página do seu espaço. É só mandar o link.
            </p>
            <ul className="mt-7 space-y-3">
              {PERGUNTAS.map(({ p, r }) => (
                <li key={p} className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <span className="bg-gray-100 text-gray-800 rounded-2xl rounded-bl-md px-4 py-2 text-[15px] font-medium">{p}</span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-600 pl-3 sm:pl-0">
                    <Check size={16} strokeWidth={3} /> {r}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <Print src="/anfitriao/comodidades.jpg" alt="Comodidades e regras da casa na página do espaço"
            legenda="Comodidades e regras, do jeito que o cliente vê" />
        </div>
      </section>

      {/* Agenda */}
      <section className="bg-gray-50 py-14 md:py-20">
        <div className="max-w-6xl mx-auto px-5 grid md:grid-cols-2 gap-10 md:gap-14 items-center">
          <div className="md:order-2">
            <h2 className="text-2xl md:text-4xl font-extrabold tracking-tight">“Qual dia tem vaga?” A agenda responde</h2>
            <p className="mt-3 text-gray-600 text-lg leading-relaxed">
              Você escolhe os dias em que recebe. O cliente só consegue reservar o que está livre, e a data reservada sai da agenda na hora.
            </p>
            <ul className="mt-6 space-y-3 text-gray-700">
              {['Sem caderninho nem print de conversa', 'Sem marcar o mesmo dia para duas pessoas', 'Bloqueie um dia quando quiser usar o espaço'].map(t => (
                <li key={t} className="flex items-start gap-3">
                  <span className="mt-0.5 w-6 h-6 rounded-full bg-primary-100 text-primary-600 flex items-center justify-center shrink-0"><Check size={15} strokeWidth={3} /></span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <Print src="/anfitriao/calendario.jpg" alt="Agenda do espaço com os dias livres para reservar"
            legenda="Agenda do espaço: só sexta, sábado e domingo livres" className="md:order-1" />
        </div>
      </section>

      {/* Vantagens */}
      <section className="max-w-6xl mx-auto px-5 py-14 md:py-20">
        <h2 className="text-center text-2xl md:text-4xl font-extrabold tracking-tight">O que muda no seu dia a dia</h2>
        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {VANTAGENS.map(({ icon: Icone, titulo, texto }) => (
            <div key={titulo} className="flex gap-4 sm:block rounded-3xl border border-gray-100 bg-white p-5 sm:p-6 shadow-sm hover:shadow-md transition-shadow">
              <span className="w-12 h-12 shrink-0 rounded-2xl bg-primary-50 text-primary-600 flex items-center justify-center"><Icone size={24} /></span>
              <div><h3 className="sm:mt-4 text-lg font-bold text-gray-900">{titulo}</h3>
              <p className="mt-1.5 text-gray-600 leading-relaxed">{texto}</p></div>
            </div>
          ))}
        </div>
      </section>

      {/* A taxa, explicada direito: o anfitrião pode repassar */}
      <section className="max-w-6xl mx-auto px-5 pb-14 md:pb-20">
        <div className="rounded-3xl bg-gradient-to-br from-primary-600 to-primary-500 text-white p-6 md:p-10 grid md:grid-cols-[1.2fr_1fr] gap-8 items-center shadow-xl shadow-primary-900/10">
          <div>
            <span className="inline-flex items-center gap-1.5 bg-white/15 px-3 py-1 rounded-full text-sm font-semibold"><Receipt size={15} /> E a taxa?</span>
            <h2 className="mt-4 text-2xl md:text-4xl font-extrabold tracking-tight">Anunciar é grátis. E a taxa, você pode repassar</h2>
            <p className="mt-3 text-white/90 text-lg leading-relaxed">
              Sem mensalidade. Nas 3 primeiras reservas, você não paga taxa. Depois, são só 7% da diária, e você pode colocar esse valor no preço para continuar recebendo o mesmo de sempre.
            </p>
            <p className="mt-3 text-white/80">Na hora de pôr o preço, o site mostra quanto você recebe. Depois das 3 primeiras reservas, ele sugere o valor certo para repassar. O cliente também paga uma taxa de serviço de 8%, somada à diária.</p>
          </div>
          <div className="rounded-2xl bg-white text-gray-900 p-5 md:p-6">
            <p className="text-sm font-semibold text-gray-500">Exemplo: você quer receber R$ 400</p>
            <div className="mt-4 space-y-3 text-[15px]">
              <div className="flex justify-between gap-3"><span className="text-gray-600">Diária anunciada</span><b>R$ 430,11</b></div>
              <div className="flex justify-between gap-3"><span className="text-gray-600">Taxa do anfitrião (7%)</span><b className="text-gray-500">− R$ 30,11</b></div>
              <div className="flex justify-between gap-3 border-t border-gray-100 pt-3"><span className="font-semibold text-emerald-700">Você recebe</span><b className="text-emerald-700 text-lg">R$ 400,00</b></div>
            </div>
            <p className="mt-4 text-xs text-gray-400">Nas 3 primeiras reservas, você recebe a diária inteira. Valores antes das tarifas do Mercado Pago.</p>
          </div>
        </div>
      </section>

      <div className="bg-orange-50 border-y border-orange-100 px-4 py-3 text-center text-sm text-orange-900">
        Conhece outro dono de piscina ou chácara? Ganhe R$ 30 quando o espaço dele for aprovado. <Link to="/indique" className="font-semibold underline">Saiba como</Link>
      </div>

      {/* Formulário */}
      <section ref={formRef} className="scroll-mt-16 bg-gradient-to-b from-white to-primary-50/60">
        <div className="max-w-xl mx-auto px-5 py-14 md:py-20">
          {!enviado ? (
            <>
              <div className="text-center mb-7">
                <h2 className="text-2xl md:text-4xl font-extrabold tracking-tight">Monte a página do seu espaço</h2>
                <p className="mt-3 text-gray-600">Comece aqui. Depois é só criar sua conta, com nome e WhatsApp já preenchidos.</p>
              </div>

              <form className="bg-white rounded-3xl border border-gray-100 shadow-xl shadow-primary-900/5 p-5 md:p-7 space-y-4" onSubmit={(event) => { event.preventDefault(); handleSubmit() }}>
                <div>
                  <span id="lead-tipo" className="text-sm font-semibold text-gray-700 block mb-1.5">O que você tem?</span>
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
        </div>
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

/* Celular com a captura real da página de um espaço no PoolDay. */
function Celular({ src, alt }) {
  return (
    <figure className="mx-auto relative">
      <div className="absolute inset-x-6 top-10 bottom-6 bg-primary-400/30 blur-3xl rounded-full" aria-hidden="true" />
      <div className="relative rounded-[2.6rem] bg-gray-900 p-2.5 shadow-2xl w-[260px] md:w-[290px] rotate-[2deg]">
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-20 h-5 bg-gray-900 rounded-b-2xl z-10" />
        <div className="rounded-[2.1rem] overflow-hidden bg-white aspect-[9/18.5]">
          <img src={src} alt={alt} className="w-full h-full object-cover object-top" />
        </div>
      </div>
      <figcaption className="mt-4 text-center text-xs text-gray-500">Página real do PoolDay · espaço de exemplo, fotos ilustrativas</figcaption>
    </figure>
  )
}

/* Pedaço da página real do espaço, num cartão. */
function Print({ src, alt, legenda, className = '' }) {
  return (
    <figure className={`mx-auto w-full max-w-md ${className}`}>
      <div className="rounded-3xl bg-white p-2 shadow-xl shadow-gray-900/10 ring-1 ring-gray-100">
        <img src={src} alt={alt} loading="lazy" className="w-full rounded-2xl" />
      </div>
      <figcaption className="mt-3 text-center text-xs text-gray-500">{legenda}</figcaption>
    </figure>
  )
}

const CADASTRO_PASSOS = [
  { icon: UserPlus, titulo: 'Crie sua conta', texto: 'E-mail e senha. Seu nome e WhatsApp já vão preenchidos.' },
  { icon: Camera, titulo: 'Monte a página do espaço', texto: 'Fotos, comodidades e regras. Não coloque telefone nem @ nas fotos.' },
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
