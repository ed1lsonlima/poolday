import { Clock3 } from 'lucide-react'

// Primeira coisa que o anfitrião vê depois de enviar o espaço, enquanto ele estiver em análise.
export default function PropertyReviewNotice({ properties, needsVerification }) {
  const waiting = properties.filter(property => property.moderation_status === 'pending')
  if (!waiting.length) return null
  const many = waiting.length > 1
  return <section role="status" className="rounded-2xl border border-primary-200 bg-primary-50 p-5 mb-6 flex items-start gap-4">
    <span className="w-11 h-11 rounded-full bg-primary-500 text-white flex items-center justify-center shrink-0"><Clock3 size={22}/></span>
    <div className="min-w-0">
      <h2 className="font-bold text-lg text-gray-900">{many ? `Seus ${waiting.length} espaços estão em análise` : 'Seu espaço está em análise'}</h2>
      {!many && <p className="text-sm font-semibold text-primary-800 break-words">{waiting[0].name}</p>}
      <p className="text-sm text-gray-700 mt-1">Recebemos tudo certinho. A equipe do PoolDay vai conferir o anúncio e avisar você pelo WhatsApp e aqui no painel quando {many ? 'forem aprovados' : 'for aprovado'}.</p>
      {needsVerification && <p className="text-sm text-gray-600 mt-2">Enquanto isso, você já pode enviar o vídeo da piscina, mais abaixo.</p>}
    </div>
  </section>
}
