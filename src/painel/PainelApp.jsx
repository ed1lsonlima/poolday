import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, BarChart3, CalendarDays, ExternalLink, MapPin, RefreshCw, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { EXIGIR_CODIGO_ADMIN } from '../lib/adminAccess'
import AdminMFA from '../components/common/AdminMFA'
import { PERIODOS, diaCurto, dinheiro, nomeOrigem, nomeTipo, numero, quando, taxaCadastro } from './painelData'

function Card({ icon: Icon, titulo, children, nota }) {
  return <section className="bg-white rounded-2xl border border-gray-100 p-4 sm:p-5">
    <div className="flex items-center justify-between gap-3 mb-3"><h2 className="font-bold text-gray-900 flex items-center gap-2">{Icon && <Icon size={18} className="text-primary-500"/>}{titulo}</h2>{nota && <span className="text-xs text-gray-400 text-right">{nota}</span>}</div>
    {children}
  </section>
}

function Numero({ rotulo, valor, detalhe, destaque }) {
  return <div className={`rounded-2xl border p-4 ${destaque ? 'painel-destaque bg-primary-500 border-primary-500 text-white' : 'bg-white border-gray-100'}`}>
    <p className={`text-xs ${destaque ? 'text-white/80' : 'text-gray-500'}`}>{rotulo}</p>
    <p className="text-2xl font-extrabold mt-1">{valor}</p>
    {detalhe && <p className={`text-xs mt-1 ${destaque ? 'text-white/80' : 'text-gray-400'}`}>{detalhe}</p>}
  </div>
}

function Barras({ itens, rotulo = item => item.nome }) {
  const maximo = Math.max(1, ...itens.map(item => Number(item.total)))
  if (!itens.length) return <p className="text-sm text-gray-400">Ainda sem dados neste período.</p>
  return <ul className="space-y-2">{itens.map(item => <li key={item.nome}>
    <div className="flex justify-between gap-3 text-sm"><span className="truncate text-gray-700">{rotulo(item)}</span><b className="text-gray-900">{numero(item.total)}</b></div>
    <div className="h-1.5 rounded-full bg-gray-100 mt-1"><div className="h-1.5 rounded-full bg-primary-400" style={{ width: `${(Number(item.total) / maximo) * 100}%` }}/></div>
  </li>)}</ul>
}

function Grafico({ dias }) {
  const maximo = Math.max(1, ...dias.map(d => Number(d.visitantes)))
  return <div>
    <div className="flex items-end gap-1 h-32" role="img" aria-label="Visitantes por dia">
      {dias.map(d => <div key={d.dia} className="flex-1 flex flex-col items-center justify-end h-full" title={`${diaCurto(d.dia)}: ${d.visitantes} visitante(s), ${d.cadastros} cadastro(s)`}>
        <div className="w-full rounded-t bg-primary-400 min-h-[2px]" style={{ height: `${(Number(d.visitantes) / maximo) * 100}%` }}/>
        {Number(d.cadastros) > 0 && <span className="w-1.5 h-1.5 rounded-full bg-[#F5A623] mt-1"/>}
      </div>)}
    </div>
    <div className="flex justify-between text-[11px] text-gray-400 mt-2"><span>{dias[0] && diaCurto(dias[0].dia)}</span><span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#F5A623]"/>dia com cadastro</span><span>{dias.at(-1) && diaCurto(dias.at(-1).dia)}</span></div>
  </div>
}

function Lista({ itens, vazio, linha }) {
  if (!itens.length) return <p className="text-sm text-gray-400">{vazio}</p>
  return <ul className="divide-y divide-gray-100">{itens.map(linha)}</ul>
}

export function Painel({ fonte = dias => supabase.rpc('painel_dono', { p_dias: dias }) }) {
  const [dias, setDias] = useState(7)
  const [dados, setDados] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    setCarregando(true); setErro('')
    const { data, error } = await fonte(dias)
    if (error) setErro(error.code === '42501' ? 'Acesso negado. Entre de novo e confirme o código.' : 'Não foi possível carregar o painel. Tente atualizar.')
    else setDados(data)
    setCarregando(false)
  }, [dias, fonte])
  useEffect(() => { carregar() }, [carregar])

  const v = dados?.visitas
  const taxa = v ? taxaCadastro(v.visitantes, dados.pessoas.novos_no_periodo) : null
  const pendencias = dados ? Number(dados.alertas.urgentes) + Number(dados.indicacoes.a_pagar) + Number(dados.espacos.em_analise) : 0
  return <main className="pb-12"><div className="max-w-5xl mx-auto px-4 py-5 sm:py-7">
    <header className="flex flex-wrap items-center justify-between gap-3 mb-5">
      <div><h1 className="font-bold text-2xl">Resumo</h1>{dados && <p className="text-xs text-gray-400 mt-0.5">Atualizado {quando(dados.gerado_em)}. Não conta você, robôs nem acessos de fora do Brasil.</p>}</div>
      <div className="flex items-center gap-2">
        <div className="flex gap-1 bg-white border border-gray-200 rounded-xl p-1" role="group" aria-label="Período">{PERIODOS.map(([valor, nome]) => <button key={valor} type="button" aria-pressed={dias === valor} onClick={() => setDias(valor)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap ${dias === valor ? 'bg-primary-500 text-white' : 'text-gray-600'}`}>{nome}</button>)}</div>
        <button type="button" onClick={carregar} disabled={carregando} aria-label="Atualizar" className="h-10 w-10 inline-flex items-center justify-center bg-white border border-gray-200 rounded-xl"><RefreshCw size={16} className={carregando ? 'animate-spin' : ''}/></button>
      </div>
    </header>

    {erro && <p role="alert" className="bg-red-50 text-red-700 p-4 rounded-xl mb-5 text-sm">{erro}</p>}
    {!dados ? (!erro && <p className="text-sm text-gray-500">Carregando...</p>) : <div className="space-y-4">
      {pendencias > 0 && <Link to="/adm" className="flex items-center gap-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-4 text-sm">
        <AlertTriangle size={20} className="shrink-0"/>
        <span className="flex-1">Precisa da sua atenção: {[
          Number(dados.alertas.urgentes) > 0 && `${dados.alertas.urgentes} alerta(s) urgente(s)`,
          Number(dados.espacos.em_analise) > 0 && `${dados.espacos.em_analise} espaço(s) para aprovar`,
          Number(dados.indicacoes.a_pagar) > 0 && `${dados.indicacoes.a_pagar} indicação(ões) para pagar`,
        ].filter(Boolean).join(' · ')}</span>
        <b className="shrink-0">Abrir Adm</b>
      </Link>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Numero destaque rotulo="Visitantes" valor={numero(v.visitantes)} detalhe={`${numero(v.paginas)} páginas vistas`}/>
        <Numero rotulo="Novos cadastros" valor={numero(dados.pessoas.novos_no_periodo)} detalhe={taxa === null ? `${numero(dados.pessoas.clientes)} clientes · ${numero(dados.pessoas.anfitrioes)} anfitriões` : `${taxa}% dos visitantes`}/>
        <Numero rotulo="Espaços no ar" valor={numero(dados.espacos.no_ar)} detalhe={`${numero(dados.espacos.em_analise)} esperando aprovação`}/>
        <Numero rotulo="Reservas pagas" valor={numero(dados.reservas.no_periodo)} detalhe={`${dinheiro(dados.dinheiro.pago_no_periodo)} no período`}/>
      </div>

      <Card icon={BarChart3} titulo="Visitantes por dia"><Grafico dias={v.por_dia}/></Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card icon={ExternalLink} titulo="De onde vieram"><Barras itens={v.origens} rotulo={item => nomeOrigem(item.nome)}/></Card>
        <Card icon={MapPin} titulo="Cidades" nota="Aproximadas, pela internet"><Barras itens={v.cidades}/>
          {Number(v.fora_do_brasil) > 0 && <p className="text-xs text-gray-400 mt-3">{numero(v.fora_do_brasil)} acesso(s) de fora do Brasil não contados (quase sempre robôs).</p>}</Card>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card icon={Users} titulo="Últimos cadastros" nota={`${numero(dados.pessoas.clientes)} clientes · ${numero(dados.pessoas.anfitrioes)} anfitriões`}>
          <Lista itens={dados.pessoas.ultimos_cadastros} vazio="Nenhum cadastro ainda." linha={p => <li key={`${p.nome}${p.criado}`} className="py-2 flex justify-between gap-3 text-sm"><span className="min-w-0"><b className="block truncate">{p.nome}</b><span className="text-xs text-gray-400">{nomeTipo(p.tipo)}{p.cidade ? ` · ${p.cidade}` : ''}</span></span><span className="text-xs text-gray-400 shrink-0">{quando(p.criado)}</span></li>}/>
        </Card>
        <Card icon={CalendarDays} titulo="Próximas reservas" nota={`Comissão total: ${dinheiro(dados.dinheiro.comissao_total)}`}>
          <Lista itens={dados.reservas.proximas} vazio="Nenhuma reserva paga marcada." linha={r => <li key={`${r.data}${r.espaco}`} className="py-2 flex justify-between gap-3 text-sm"><span className="min-w-0"><b>{diaCurto(r.data)}{r.fim && r.fim !== r.data ? ` a ${diaCurto(r.fim)}` : ''}</b> <span className="text-gray-600">{r.espaco}</span></span><span className="text-xs text-gray-500 shrink-0">{dinheiro(r.total)}</span></li>}/>
          <p className="text-xs text-gray-400 mt-3">{numero(dados.reservas.confirmadas)} reserva(s) paga(s) desde o início · {dinheiro(dados.dinheiro.pago_total)} pagos pelos clientes.</p>
        </Card>
      </div>
    </div>}
  </div></main>
}

export default function PainelApp() {
  const [nivel, setNivel] = useState(EXIGIR_CODIGO_ADMIN ? null : 'aal2')
  useEffect(() => {
    if (!EXIGIR_CODIGO_ADMIN) return
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => setNivel(data?.currentLevel || 'aal1'))
  }, [])
  if (!nivel) return <main className="min-h-[60vh] flex items-center justify-center text-sm text-gray-500">Carregando...</main>
  if (nivel !== 'aal2') return <main className="p-4"><AdminMFA onVerified={() => setNivel('aal2')}/></main>
  return <Painel/>
}
