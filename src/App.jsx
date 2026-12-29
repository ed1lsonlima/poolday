import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { lazy, Suspense, useEffect } from 'react'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './context/AuthContext'
import Header from './components/common/Header'
import Footer from './components/common/Footer'
import ErrorBoundary from './components/common/ErrorBoundary'
import ScrollToTop from './components/common/ScrollToTop'
import VisitTracker from './components/common/VisitTracker'
import ReferralCapture from './components/referral/ReferralCapture'
import { aplicarMeta } from './lib/metaTags'
import { metaDaPagina } from './lib/paginas'

const Home = lazy(() => import('./pages/Home'))
const Explore = lazy(() => import('./pages/Explore'))
const Register = lazy(() => import('./pages/Register'))
const Login = lazy(() => import('./pages/Login'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const PropertyDetail = lazy(() => import('./pages/PropertyDetail'))
const HostDashboard = lazy(() => import('./pages/HostDashboard'))
const NewProperty = lazy(() => import('./pages/NewProperty'))
const ClientProfile = lazy(() => import('./pages/ClientProfile'))
const BookingChat = lazy(() => import('./pages/BookingChat'))
const Configuracoes = lazy(() => import('./pages/Configuracoes'))
const OnboardingWizard = lazy(() => import('./pages/OnboardingWizard'))
const HostProfile = lazy(() => import('./pages/HostProfile'))
const AvailabilityCalendar = lazy(() => import('./pages/AvailabilityCalendar'))
const Termos = lazy(() => import('./pages/Termos'))
const Privacidade = lazy(() => import('./pages/Privacidade'))
const AcordoAnfitriao = lazy(() => import('./pages/AcordoAnfitriao'))
const Cancelamento = lazy(() => import('./pages/Cancelamento'))
const NotFound = lazy(() => import('./pages/NotFound'))
const SejaAnfitriao = lazy(() => import('./pages/SejaAnfitriao'))
const AnuncieMaceio = lazy(() => import('./pages/AnuncieMaceio'))
const ReferralLink = lazy(() => import('./pages/ReferralLink'))
const Indique = lazy(() => import('./pages/Indique'))
const IndiquePainel = lazy(() => import('./pages/IndiquePainel'))
const IndiqueRegras = lazy(() => import('./pages/IndiqueRegras'))
// Pré-visualização com dados fictícios, só no ambiente local (nunca vai para produção).
const DevPreview = import.meta.env.DEV ? lazy(() => import('./dev/DevPreview')) : null

// O Adm e o painel do dono agora ficam em /dono, com login próprio, fora do site.
function IrParaAreaDoDono({ destino }) {
  useEffect(() => { window.location.replace(destino + window.location.search) }, [destino])
  return null
}

function PageMeta() {
  const { pathname } = useLocation()
  useEffect(() => {
    // A página do espaço já chega pronta do servidor e se atualiza quando o anúncio carrega.
    if (!pathname.startsWith('/espaco/')) aplicarMeta(metaDaPagina(pathname))
  }, [pathname])
  return null
}

function PageLoading() {
  return <div className="min-h-[50vh] flex items-center justify-center" aria-label="Carregando página"><div className="animate-spin w-9 h-9 border-4 border-primary-500 border-t-transparent rounded-full" /></div>
}

function ProtectedRoute({ children, hostOnly = false }) {
  const { user, profile, loading, profileError, retryProfile } = useAuth()
  if (profileError && user && !profile) return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
      <p className="text-gray-600">{profileError}</p>
      <button className="btn-primary mt-4" onClick={retryProfile}>Tentar novamente</button>
    </div>
  )
  if (loading || (user && !profile)) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full" />
    </div>
  )
  if (!user) return <Navigate to="/entrar" replace />
  if (hostOnly && profile?.role !== 'host') return <Navigate to="/" replace />
  return children
}

function Layout({ children, noFooter = false, fullHeight = false }) {
  return (
    <div className={`flex flex-col ${fullHeight ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'}`}>
      <Header />
      <main className="flex-1 min-h-0">{children}</main>
      {!noFooter && <Footer />}
    </div>
  )
}

export default function App() {
  // Sinaliza ao CSS que o JS está vivo e vai cuidar da animação de revelar.
  // Enquanto esta classe não existir, todo bloco .reveal fica VISÍVEL
  // (ver index.css). Assim, se o JS falhar, o conteúdo nunca some —
  // só deixa de animar. Rodar cedo, aqui no topo, minimiza qualquer flash.
  useEffect(() => {
    document.documentElement.classList.add('js-reveal')
  }, [])

  return (
    <ErrorBoundary>
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <VisitTracker />
        <ReferralCapture />
        <PageMeta />
        <Toaster position="top-center" toastOptions={{ duration: 3000, style: { borderRadius: '12px', fontFamily: 'Inter, sans-serif' } }} />
        <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/" element={<Layout><Home /></Layout>} />
          <Route path="/admin" element={<IrParaAreaDoDono destino="/dono/adm" />} />
          <Route path="/painel" element={<IrParaAreaDoDono destino="/dono" />} />
          <Route path="/explorar" element={<Layout><Explore /></Layout>} />
          <Route path="/espaco/:id" element={<Layout noFooter><PropertyDetail /></Layout>} />
          <Route path="/anfitriao/:id/perfil" element={<Layout><HostProfile /></Layout>} />
          <Route path="/cadastro" element={<Register />} />
          {/* Landing do Google Ads pra captar anfitriao (standalone, sem Header/Footer) */}
          <Route path="/seja-anfitriao" element={<SejaAnfitriao />} />
          <Route path="/anunciar-piscina-maceio" element={<Layout><AnuncieMaceio /></Layout>} />
          <Route path="/i/:codigo" element={<ReferralLink />} />
          <Route path="/indique" element={<Layout><Indique /></Layout>} />
          <Route path="/indique/painel" element={<ProtectedRoute><Layout><IndiquePainel /></Layout></ProtectedRoute>} />
          <Route path="/indique/regras" element={<IndiqueRegras />} />
          <Route path="/indique-e-ganhe" element={<Navigate to="/indique/painel" replace />} />
          {DevPreview && <Route path="/dev/:screen" element={<DevPreview />} />}
          <Route path="/entrar" element={<Login />} />
          <Route path="/recuperar-senha" element={<ForgotPassword />} />
          <Route path="/redefinir-senha" element={<ResetPassword />} />
          <Route path="/termos" element={<Termos />} />
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="/acordo-anfitriao" element={<AcordoAnfitriao />} />
          <Route path="/cancelamento" element={<Cancelamento />} />
          <Route path="/perfil" element={<ProtectedRoute><Layout><ClientProfile /></Layout></ProtectedRoute>} />
          <Route path="/configuracoes" element={<ProtectedRoute><Layout><Configuracoes /></Layout></ProtectedRoute>} />
          <Route path="/reservas" element={<ProtectedRoute><Layout><ClientProfile tab="reservas" /></Layout></ProtectedRoute>} />
          <Route path="/reserva/:id/chat" element={<ProtectedRoute><Layout noFooter fullHeight><BookingChat /></Layout></ProtectedRoute>} />
          <Route path="/favoritos" element={<ProtectedRoute><Layout><ClientProfile tab="favoritos" /></Layout></ProtectedRoute>} />
          <Route path="/anfitriao" element={<ProtectedRoute hostOnly><Layout><HostDashboard /></Layout></ProtectedRoute>} />
          <Route path="/anfitriao/boas-vindas" element={<Navigate to="/anfitriao/cadastrar-espaco" replace />} />
          <Route path="/anfitriao/cadastrar-espaco" element={<ProtectedRoute hostOnly><Layout noFooter><OnboardingWizard /></Layout></ProtectedRoute>} />
          <Route path="/anfitriao/nova-piscina" element={<ProtectedRoute hostOnly><Layout noFooter><OnboardingWizard /></Layout></ProtectedRoute>} />
          <Route path="/anfitriao/:id/calendario" element={<ProtectedRoute hostOnly><Layout><AvailabilityCalendar /></Layout></ProtectedRoute>} />
          <Route path="/anfitriao/editar/:id" element={<ProtectedRoute hostOnly><Layout><NewProperty /></Layout></ProtectedRoute>} />
          <Route path="*" element={<Layout><NotFound /></Layout>} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
    </ErrorBoundary>
  )
}

