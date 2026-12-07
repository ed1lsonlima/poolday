import { Painel } from '../painel/PainelApp'
import { painelExemplo } from '../dev/DevPreview'

// Só para conferir o visual no computador de desenvolvimento (nunca vai para produção).
const fonte = async () => ({ data: painelExemplo, error: null })
export default function ExemploDono() {
  return <div className="min-h-screen bg-[#f6f9fc]"><Painel fonte={fonte}/></div>
}
