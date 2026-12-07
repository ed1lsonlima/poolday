import { lazy, Suspense, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { BarChart3, LayoutDashboard, LogOut, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import AdminMFA from '../components/common/AdminMFA'

const PainelDono = lazy(() => import('../painel/PainelApp'))
const AdminDashboard = lazy(() => import('../pages/AdminDashboard'))

// Pergunta à API se esta conta é da administração; depois confere se o código do autenticador já foi confirmado.
async function verificarAcesso() {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return 'sem_sessao'
  const resposta = await fetch('/api/admin?action=access', { headers: { Authorization: `Bearer ${session.access_token}` } })
  if (resposta.status === 401) return 'sem_sessao'
  if (!resposta.ok) return 'negado'
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  return data?.currentLevel === 'aal2' ? 'ok' : 'mfa'
}

function Entrar({ aviso }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  async function enviar(event) {
    event.preventDefault()
    setOcupado(true); setErro('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
    setOcupado(false)
    if (error) setErro('E-mail ou senha incorretos.')
  }
  return <main className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
    <form onSubmit={enviar} className="w-full max-w-sm bg-white rounded-3xl p-7 shadow-xl space-y-4">
      <div className="flex items-center gap-3"><span className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center"><ShieldCheck size={22}/></span>
        <div><h1 className="font-extrabold text-gray-900">Área do dono</h1><p className="text-xs text-gray-500">PoolDay · acesso restrito</p></div></div>
      {aviso && <p className="text-sm bg-red-50 border border-red-100 text-red-700 rounded-xl p-3">{aviso}</p>}
      <label className="block text-sm font-semibold text-gray-700">E-mail<input className="input-field mt-1" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required/></label>
      <label className="block text-sm font-semibold text-gray-700">Senha<input className="input-field mt-1" type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} required/></label>
      {erro && <p className="text-sm text-red-600">{erro}</p>}
      <button className="btn-primary w-full disabled:opacity-60" disabled={ocupado}>{ocupado ? 'Entrando...' : 'Entrar'}</button>
      <p className="text-xs text-gray-400">Depois da senha, o site pede o código do aplicativo autenticador.</p>
    </form>
  </main>
}

function Topo({ email }) {
  const aba = ({ isActive }) => `inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold ${isActive ? 'bg-white text-slate-900' : 'text-slate-200 hover:bg-slate-800'}`
  return <header className="bg-slate-900 text-white">
    <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
      <span className="font-extrabold mr-2">PoolDay · Área do dono</span>
      <nav className="flex gap-1"><NavLink to="/" end className={aba}><BarChart3 size={16}/>Números</NavLink><NavLink to="/adm" className={aba}><LayoutDashboard size={16}/>Adm</NavLink></nav>
      <span className="ml-auto text-xs text-slate-400 hidden sm:inline">{email}</span>
      <button onClick={() => supabase.auth.signOut()} className="inline-flex items-center gap-1 text-sm text-slate-200 hover:text-white"><LogOut size={16}/>Sair</button>
    </div>
  </header>
}

export default function DonoApp() {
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
      if (resultado === 'negado') {
        setAviso('Esta conta não tem acesso à área do dono.')
        await supabase.auth.signOut()
        return
      }
      setAcesso(resultado)
    }).catch(() => vivo && setAcesso('erro'))
    return () => { vivo = false }
  }, [sessao?.user?.id, sessao])

  if (sessao === undefined || (sessao && !acesso)) return <main className="min-h-screen flex items-center justify-center text-sm text-gray-500">Carregando...</main>
  if (!sessao || acesso === 'sem_sessao') return <Entrar aviso={aviso}/>
  if (acesso === 'erro') return <main className="min-h-screen flex items-center justify-center text-sm text-red-600">Não foi possível conferir o acesso. Recarregue a página.</main>
  if (acesso === 'mfa') return <main className="min-h-screen bg-[#f6f9fc] p-4"><AdminMFA onVerified={() => setAcesso('ok')}/></main>

  return <div className="min-h-screen bg-[#f6f9fc]">
    <Topo email={sessao.user.email}/>
    <Suspense fallback={<p className="p-8 text-sm text-gray-500">Carregando...</p>}>
      <Routes>
        <Route path="/" element={<PainelDono/>}/>
        <Route path="/adm" element={<div className="max-w-7xl mx-auto px-4 py-6"><AdminDashboard/></div>}/>
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>
    </Suspense>
  </div>
}
