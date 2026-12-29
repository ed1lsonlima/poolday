import { useState } from 'react'
import { useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import AdminPanel from '../components/admin/AdminPanel'
import { Painel } from '../painel/PainelApp'
import HostVerificationCard from '../components/host/HostVerificationCard'
import VisitConsentField from '../components/host/VisitConsentField'
import HostPriceField from '../components/common/HostPriceField'
import PropertyVideoField from '../components/common/PropertyVideoField'
import ArrivalFields from '../components/common/ArrivalFields'
import ExemplosTexto from '../components/common/ExemplosTexto'
import PropertyCard from '../components/common/PropertyCard'
import { EXEMPLOS_DESCRICAO, EXEMPLOS_REGRAS } from '../lib/exemplosAnuncio'
import { espacoExemplo } from './espacoExemplo'
import CityField from '../components/common/CityField'

// Somente em desenvolvimento (import.meta.env.DEV): telas com dados fictícios, sem banco nem login.
const day = offset => new Date(Date.now() - offset * 864e5).toISOString()
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const users = [
  { id: uid(1), name: 'Dono PoolDay', email: 'dono@exemplo.test', role: 'host', city: 'Maceió', state: 'AL', verified: true, created_at: day(90) },
  { id: uid(2), name: 'Ana Anfitriã', email: 'ana@exemplo.test', role: 'host', city: 'Arapiraca', state: 'AL', created_at: day(2), phone: '82900000001' },
  { id: uid(3), name: 'Bruno Cliente', email: 'bruno@exemplo.test', role: 'client', city: 'Recife', state: 'PE', created_at: day(5) },
  { id: uid(4), name: 'Carla Indicadora', email: 'carla@exemplo.test', role: 'client', city: 'Maceió', state: 'AL', created_at: day(20) },
  { id: uid(5), name: 'Davi Chácaras', email: 'davi@exemplo.test', role: 'host', city: 'Palmeira dos Índios', state: 'AL', created_at: day(4) },
]
const properties = [
  { id: uid(11), host_id: uid(2), name: 'Piscina com deck (exemplo)', city: 'Arapiraca', state: 'AL', price_per_day: 350, moderation_status: 'pending', is_active: false, description: 'Piscina, churrasqueira e área coberta.', images: [], created_at: day(1) },
  { id: uid(12), host_id: uid(5), name: 'Chácara Sombra (exemplo)', city: 'Palmeira dos Índios', state: 'AL', price_per_day: 500, moderation_status: 'approved', is_active: true, images: [], created_at: day(3) },
  { id: uid(13), host_id: uid(1), pausado_pela_adm: true, name: 'Espaço de teste (exemplo)', city: 'Maceió', state: 'AL', price_per_day: 1, moderation_status: 'approved', is_active: false, images: [], created_at: day(40) },
]
const bookings = [
  { id: uid(21), client_id: uid(3), host_id: uid(5), property_id: uid(12), date: day(-6).slice(0, 10), status: 'confirmed', total_amount: 550, paid_amount: 550, created_at: day(2) },
  { id: uid(22), client_id: uid(3), host_id: uid(5), property_id: uid(12), date: day(-9).slice(0, 10), status: 'pending', payment_state: 'awaiting_first_payment', paid_amount: 0, total_amount: 550, hold_expires_at: day(1), created_at: day(1) },
]
const data = {
  users, properties, bookings,
  payments: [{ payment_id: '123456789', booking_id: uid(21), host_id: uid(5), status: 'approved', amount: 550, refunded_amount: 0, platform_fee: 0, host_net: 500, payment_created_at: day(2), provider_updated_at: day(2) }],
  events: [
    { id: uid(31), kind: 'signup', severity: 'info', title: 'Novo cadastro: Bruno Cliente', created_at: day(5) },
    { id: uid(32), kind: 'booking', severity: 'info', title: 'Nova tentativa de reserva', entity_id: uid(22), created_at: day(1) },
    { id: uid(33), kind: 'booking_status', severity: 'info', title: 'Reserva cancelada ou expirada', created_at: day(1) },
    { id: uid(34), kind: 'contact', severity: 'review', title: 'Possível contato externo no anúncio', entity_id: uid(11), created_at: day(1) },
  ],
  audit: [{ id: uid(41), action: 'approve_property', entity_id: uid(12), reason: 'Aprovado após revisão do anúncio.', created_at: day(3) }],
  verifications: [{ host_id: uid(2), due_at: day(-5) }, { host_id: uid(5), due_at: day(1) }],
  chatReports: [],
  chatModeration: [{ id: uid(51), booking_id: uid(21), created_at: day(1) }],
  referrers: [{ user_id: uid(4), codigo: 'ab12cd34', nome: 'Carla Indicadora', whatsapp: '82900000004', chave_pix: 'carla@exemplo.test', ativo: true, created_at: day(15) }],
  referrals: [
    { id: uid(61), indicador_id: uid(4), anfitriao_id: uid(5), property_id: uid(12), status: 'a_pagar', valor_centavos: 2000, created_at: day(4), aprovada_em: day(3) },
    { id: uid(62), indicador_id: uid(4), anfitriao_id: uid(2), property_id: uid(11), status: 'aguardando_aprovacao', valor_centavos: 2000, created_at: day(2) },
  ],
  generatedAt: new Date().toISOString(), ownerId: uid(1),
}
const listaExemplo = [
  { id: 1, nome: 'maria exemplo', whatsapp: '82900000001', cidade: 'Maceió', created_at: day(1), procura_avisado_em: null, abertura_avisado_em: null },
  { id: 2, nome: 'JOSÉ DE EXEMPLO COM UM NOME BEM COMPRIDO PARA TESTAR', whatsapp: '5582900000002', cidade: 'Barra de São Miguel', created_at: day(2), procura_avisado_em: day(1), abertura_avisado_em: null },
  { id: 3, nome: 'Rita Fictícia', whatsapp: '558200', cidade: null, created_at: day(3), procura_avisado_em: null, abertura_avisado_em: null },
]
const CAMPO_AVISADO = { procura: 'procura_avisado_em', abertura: 'abertura_avisado_em' }
const fake = async () => { toast.success('Pré-visualização: nada foi enviado.'); return true }

function AdminPreview() {
  const [tab, setTab] = useState('overview')
  const [listaEspera, setListaEspera] = useState(listaExemplo)
  const [clientesAbertos, setClientesAbertos] = useState(false)
  async function agir(body) {
    if (body.action === 'marcar_lista_espera') setListaEspera(atual => atual.map(item => item.id === body.id ? { ...item, [CAMPO_AVISADO[body.modelo]]: body.avisado ? new Date().toISOString() : null } : item))
    if (body.action === 'definir_clientes_abertos') setClientesAbertos(body.abertos)
    return fake()
  }
  return <AdminPanel data={{ ...data, listaEspera, clientesAbertos }} tab={tab} onTab={setTab} busy={false} error="" onReload={async () => {}} acting={false} onAction={agir} onApprove={fake}
    onOpenProperty={async id => ({ ...properties.find(p => p.id === id), type: 'pool', max_capacity: 20, hora_inicio: 8, hora_fim: 18, available_days: [0, 6], amenities: ['Churrasqueira'], address: 'Endereço fictício' })}
    onOpenChat={async id => ({ booking: { id }, acceptances: [], messages: [{ id: 'm1', sender_id: uid(3), content: 'Olá! Chego às 9h.', created_at: day(1) }], reports: [], moderation: [{ id: 'x', kind: 'telefone', content: '[bloqueado]' }], hasMore: false })}/>
}



function VerificationPreview() {
  const [checked, setChecked] = useState(false)
  return <div className="max-w-3xl mx-auto p-4 space-y-4"><HostVerificationCard dueAt={day(-15)} verified={false} userId={uid(2)}/><HostVerificationCard dueAt={day(1)} verified={false} userId={uid(5)}/><VisitConsentField checked={checked} onChange={setChecked}/></div>
}

export const painelExemplo = {"dias":7,"gerado_em":"2026-12-07T20:48:47.561Z","visitas":{"visitantes":38,"paginas":142,"fora_do_brasil":9,"por_dia":[{"dia":"2026-12-01","visitantes":4,"cadastros":0},{"dia":"2026-12-02","visitantes":7,"cadastros":1},{"dia":"2026-12-03","visitantes":3,"cadastros":0},{"dia":"2026-12-04","visitantes":9,"cadastros":0},{"dia":"2026-12-05","visitantes":12,"cadastros":2},{"dia":"2026-12-06","visitantes":6,"cadastros":0},{"dia":"2026-12-07","visitantes":10,"cadastros":1}],"origens":[{"nome":"instagram","total":17},{"nome":"direto","total":12},{"nome":"whatsapp","total":6},{"nome":"google","total":3}],"cidades":[{"nome":"Palmeira dos Índios / AL","total":14},{"nome":"Maceió / AL","total":9},{"nome":"Arapiraca / AL","total":5},{"nome":"Curitiba / PR","total":1}]},"pessoas":{"clientes":21,"anfitrioes":4,"novos_no_periodo":4,"ultimos_cadastros":[{"nome":"Maria Souza","tipo":"client","cidade":"Maceió / AL","criado":"2026-12-07T19:48:47.562Z"},{"nome":"João Lima","tipo":"host","cidade":"Arapiraca / AL","criado":"2026-12-05T20:48:47.562Z"}]},"espacos":{"no_ar":3,"em_analise":1},"reservas":{"confirmadas":5,"no_periodo":2,"proximas":[{"data":"2026-12-13","espaco":"Chácara Recanto","total":450},{"data":"2026-12-20","espaco":"Piscina do Sol","total":380}]},"dinheiro":{"pago_total":2150,"pago_no_periodo":830,"comissao_total":180},"alertas":{"urgentes":1,"lista":[]},"indicacoes":{"em_andamento":2,"a_pagar":1}}
const fontePainel = async () => ({ data: painelExemplo, error: null })

export default function DevPreview() {
  const { screen } = useParams()
  if (screen === 'verificacao') return <VerificationPreview/>
  if (screen === 'painel') return <Painel fonte={fontePainel}/>
  if (screen === 'cadastro') return <CadastroPreview/>
  if (screen === 'cidades') return <CidadesPreview/>
  return <AdminPreview/>
}

function CadastroPreview() {
  const [form, setForm] = useState({ price_per_day: '500', description: '', rules: '', checkin_instructions: '', address: '', cep: '', landmark: '', map_url: '' })
  const update = (campo, valor) => setForm(anterior => ({ ...anterior, [campo]: valor }))
  return <main className="max-w-2xl mx-auto p-4 space-y-4 bg-gray-50">
    <div className="card p-5"><HostPriceField value={form.price_per_day} onChange={valor => update('price_per_day', valor)}/></div>
    <div className="card p-5"><PropertyVideoField userId="00000000-0000-4000-8000-000000000001" value={form.video_url} onChange={valor => update('video_url', valor)}/></div>
    <div className="card p-5"><p className="text-sm font-semibold text-gray-700 mb-1.5">Descrição pública</p><textarea aria-label="Descrição" className="input-field min-h-24" value={form.description} onChange={e => update('description', e.target.value)}/><ExemplosTexto exemplos={EXEMPLOS_DESCRICAO} value={form.description} onChange={valor => update('description', valor)}/>
      <p className="text-sm font-semibold text-gray-700 mb-1.5 mt-5">Regras</p><textarea aria-label="Regras" className="input-field min-h-24" value={form.rules} onChange={e => update('rules', e.target.value)}/><ExemplosTexto exemplos={EXEMPLOS_REGRAS} value={form.rules} onChange={valor => update('rules', valor)}/></div>
    <div className="card p-5"><ArrivalFields form={form} update={update}/></div>
    <div className="w-72"><PropertyCard property={espacoExemplo}/></div>
  </main>
}

function CidadesPreview() {
  const [local, setLocal] = useState({ state: 'AL', city: '', municipality_code: null })
  return <div className="max-w-xl mx-auto p-4 space-y-3"><CityField value={local} onChange={v => setLocal(prev => ({ ...prev, ...v }))} required label="Cidade e estado"/><p className="text-sm" data-teste="escolhido">{local.state} / {local.city || '-'}</p></div>
}
