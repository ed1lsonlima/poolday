import { Check, Plus } from 'lucide-react'
import { alternarExemplo, temExemplo } from '../../lib/exemplosAnuncio'

// Frases prontas embaixo de um campo de texto: tocar adiciona, tocar de novo tira.
export default function ExemplosTexto({ exemplos, value, onChange }) {
  return <div className="mt-2">
    <p className="text-xs text-gray-500 mb-2">Toque para adicionar. Depois você pode mudar o texto.</p>
    <div className="flex flex-wrap gap-2">
      {exemplos.map(exemplo => {
        const ativo = temExemplo(value, exemplo)
        return <button key={exemplo.rotulo} type="button" aria-pressed={ativo} title={exemplo.texto}
          onClick={() => onChange(alternarExemplo(value, exemplo, exemplos))}
          className={`inline-flex items-center gap-1.5 min-h-10 px-3 rounded-full border text-sm font-medium transition-colors ${ativo ? 'bg-primary-50 border-primary-500 text-primary-700' : 'bg-white border-gray-200 text-gray-600 hover:border-primary-300'}`}>
          {ativo ? <Check size={14}/> : <Plus size={14}/>}{exemplo.rotulo}
        </button>
      })}
    </div>
  </div>
}
