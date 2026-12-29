import { Link } from 'react-router-dom'
import { ArrowRight, Check, MapPin } from 'lucide-react'
import { ANUNCIE_MACEIO } from '../lib/anuncieMaceio'

const CADASTRO = '/cadastro?role=host&origem=anunciar-piscina-maceio'
const Cadastrar = ({ children }) => <Link to={CADASTRO} className="inline-flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-bold text-lg py-4 px-7 rounded-2xl transition-colors">{children} <ArrowRight size={20}/></Link>

// Guia para donos de Maceió e região. O texto mora em lib/anuncieMaceio.js e também vai no HTML lido pelo Google.
export default function AnuncieMaceio() {
  const { titulo, intro, blocos, perguntas } = ANUNCIE_MACEIO
  return <article className="bg-white text-gray-900">
    <header className="bg-gradient-to-b from-primary-50 to-white pt-10 pb-10 md:pt-16">
      <div className="max-w-3xl mx-auto px-5">
        <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700"><MapPin size={16}/> Maceió e região, Alagoas</p>
        <h1 className="mt-3 text-[2rem] leading-[1.15] md:text-5xl font-extrabold tracking-tight">{titulo}</h1>
        {intro.map(texto => <p key={texto} className="mt-4 text-lg text-gray-600 leading-relaxed">{texto}</p>)}
        <div className="mt-7 flex flex-col sm:flex-row gap-3"><Cadastrar>Cadastrar meu espaço</Cadastrar>
          <Link to="/seja-anfitriao" className="inline-flex items-center justify-center font-semibold text-lg py-4 px-7 rounded-2xl border border-gray-200 bg-white text-gray-700 hover:border-primary-300">Ver como fica a página</Link></div>
        <p className="mt-3 text-sm text-gray-500">Grátis para anunciar. Sem mensalidade.</p>
      </div>
    </header>
    <div className="max-w-3xl mx-auto px-5 pb-6">
      {blocos.map(bloco => <section key={bloco.titulo} className="py-8 border-t border-gray-100">
        <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">{bloco.titulo}</h2>
        {bloco.texto && <p className="mt-3 text-gray-600 leading-relaxed">{bloco.texto}</p>}
        <ul className="mt-5 space-y-3">{bloco.itens.map(item => <li key={item} className="flex items-start gap-3 text-gray-700 leading-relaxed"><Check size={18} strokeWidth={3} className="mt-1 shrink-0 text-primary-600"/><span>{item}</span></li>)}</ul>
      </section>)}
      <section className="py-8 border-t border-gray-100">
        <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">Perguntas de quem vai anunciar</h2>
        {perguntas.map(({ p, r }) => <div key={p} className="mt-5"><h3 className="font-bold">{p}</h3><p className="mt-1 text-gray-600 leading-relaxed">{r}</p></div>)}
      </section>
      <div className="rounded-3xl bg-primary-50 p-6 md:p-8 text-center">
        <h2 className="text-2xl font-extrabold">Já tem as fotos? Comece por elas</h2>
        <p className="mt-2 mb-5 text-gray-600">O cadastro guarda o rascunho neste aparelho. Dá para parar e continuar depois.</p>
        <Cadastrar>Cadastrar meu espaço</Cadastrar>
      </div>
    </div>
  </article>
}
