import { lazy, Suspense, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { BarChart3, LayoutDashboard, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { EXIGIR_CODIGO_ADMIN, entrouComGoogle } from '../lib/adminAccess'
import AdminMFA from '../components/common/AdminMFA'

const PainelDono = lazy(() => import('../painel/PainelApp'))
const AdminDashboard = lazy(() => import('../pages/AdminDashboard'))
// Só no computador de desenvolvimento: /dono/exemplo mostra o painel com dados fictícios, sem login.
const Exemplo = import.meta.env.DEV ? lazy(() => import('./ExemploDono')) : null

// Pergunta à API se esta conta é da administração; depois confere se o login foi pelo Google (e o código do autenticador, se estiver ligado).
async function verificarAcesso() {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return 'sem_sessao'
  const resposta = await fetch('/api/admin?action=access', { headers: { Authorization: `Bearer ${session.access_token}` } })
  if (resposta.status === 401) return 'sem_sessao'
  if (!resposta.ok) return 'negado'
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (!entrouComGoogle(data?.currentAuthenticationMethods)) return 'google'
  return !EXIGIR_CODIGO_ADMIN || data?.currentLevel === 'aal2' ? 'ok' : 'mfa'
}

function Entrar({ aviso }) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  async function entrarComGoogle() {
    setOcupado(true); setErro('')
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/dono` } })
    if (error) { setOcupado(false); setErro('Não foi possível abrir o login do Google. Tente de novo.') }
  }
  return <main className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
    <div className="w-full max-w-sm bg-white rounded-3xl p-7 shadow-xl space-y-4">
      <div className="flex items-center gap-3"><span className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center"><ShieldCheck size={22}/></span>
        <div><h1 className="font-extrabold text-gray-900">Área do dono</h1><p className="text-xs text-gray-500">PoolDay · acesso restrito</p></div></div>
      {aviso && <p className="text-sm bg-red-50 border border-red-100 text-red-700 rounded-xl p-3">{aviso}</p>}
      <button type="button" onClick={entrarComGoogle} disabled={ocupado} className="w-full inline-flex items-center justify-center gap-3 border border-gray-300 rounded-xl py-3 font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-60">
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        {ocupado ? 'Abrindo o Google...' : 'Entrar com Google'}
      </button>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <p className="text-xs text-gray-400">Use a conta Google da administração.</p>
    </div>
  </main>
}

// Modo claro ou escuro, guardado neste aparelho. Na primeira vez, segue o celular/computador.
const CHAVE_TEMA = 'poolday-dono-tema'
function temaInicial() {
  const salvo = localStorage.getItem(CHAVE_TEMA)
  if (salvo === 'claro' || salvo === 'escuro') return salvo
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'
}
function useTema() {
  const [tema, setTema] = useState(temaInicial)
  useEffect(() => { document.documentElement.classList.toggle('escuro', tema === 'escuro') }, [tema])
  const trocar = novo => { localStorage.setItem(CHAVE_TEMA, novo); setTema(novo) }
  return [tema, trocar]
}

function BotaoTema({ tema, trocar, claro }) {
  const base = claro ? 'text-slate-200 hover:bg-slate-800' : 'text-gray-600 hover:bg-gray-100'
  return <div className="flex gap-1" role="group" aria-label="Modo da tela">
    <button type="button" aria-pressed={tema === 'claro'} onClick={() => trocar('claro')} className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold ${tema === 'claro' ? 'bg-primary-500 text-white' : base}`}><Sun size={14}/>Claro</button>
    <button type="button" aria-pressed={tema === 'escuro'} onClick={() => trocar('escuro')} className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold ${tema === 'escuro' ? 'bg-primary-500 text-white' : base}`}><Moon size={14}/>Escuro</button>
  </div>
}

function Topo({ email, tema, trocar }) {
  const aba = ({ isActive }) => `inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold ${isActive ? 'bg-primary-500 text-white' : 'text-slate-200 hover:bg-slate-800'}`
  return <header className="bg-slate-900 text-white">
    <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
      <span className="font-extrabold mr-2">PoolDay · Área do dono</span>
      <nav className="flex gap-1"><NavLink to="/" end className={aba}><BarChart3 size={16}/>Números</NavLink><NavLink to="/adm" className={aba}><LayoutDashboard size={16}/>Adm</NavLink></nav>
      <span className="ml-auto text-xs text-slate-400 hidden md:inline">{email}</span>
      <BotaoTema tema={tema} trocar={trocar} claro/>
      <button onClick={() => supabase.auth.signOut()} className="inline-flex items-center gap-1 text-sm text-slate-200 hover:text-white"><LogOut size={16}/>Sair</button>
    </div>
  </header>
}

export default function DonoApp() {
  const [tema, trocarTema] = useTema()
  const [sessao, setSessao] = useState(undefined)
  const [acesso, setAcesso] = useState(null)
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_evento, nova) => setSessao(nova))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (sessao === undefined) return
    if (!sessao) { setAcesso('sem_sessao'); return }
    let vivo = true
    verificarAcesso().then(async resultado => {
      if (!vivo) return
      if (resultado === 'negado' || resultado === 'google') {
        setAviso(resultado === 'google' ? 'Para abrir a área do dono, entre com o Google.' : 'Esta conta não tem acesso à área do dono.')
        await supabase.auth.signOut()
        return
      }
      setAcesso(resultado)
    }).catch(() => vivo && setAcesso('erro'))
    return () => { vivo = false }
  }, [sessao?.user?.id, sessao])

  if (Exemplo && window.location.pathname === '/dono/exemplo') return <Suspense fallback={null}><Topo email="exemplo" tema={tema} trocar={trocarTema}/><Exemplo/></Suspense>
  if (sessao === undefined || (sessao && !acesso)) return <main className="min-h-screen flex items-center justify-center text-sm text-gray-500">Carregando...</main>
  if (!sessao || acesso === 'sem_sessao') return <Entrar aviso={aviso}/>
  if (acesso === 'erro') return <main className="min-h-screen flex items-center justify-center text-sm text-red-600">Não foi possível conferir o acesso. Recarregue a página.</main>
  if (acesso === 'mfa') return <main className="min-h-screen bg-[#f6f9fc] p-4"><AdminMFA onVerified={() => setAcesso('ok')}/></main>

  return <div className="min-h-screen bg-[#f6f9fc]">
    <Topo email={sessao.user.email} tema={tema} trocar={trocarTema}/>
    <Suspense fallback={<p className="p-8 text-sm text-gray-500">Carregando...</p>}>
      <Routes>
        <Route path="/" element={<PainelDono/>}/>
        <Route path="/adm" element={<div className="max-w-7xl mx-auto px-4 py-6"><AdminDashboard/></div>}/>
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>
    </Suspense>
  </div>
}
