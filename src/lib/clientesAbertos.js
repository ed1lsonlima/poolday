import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// Pré-lançamento: o PoolDay pode estar fechado para clientes (só anfitriões se cadastram).
// Uma consulta por carregamento da página; se falhar, o site segue aberto (o servidor bloqueia a reserva de qualquer jeito).
let pedido = null
export function consultarClientesAbertos() {
  if (!pedido) pedido = supabase.rpc('clientes_abertos').then(({ data, error }) => (error ? true : data !== false), () => true)
  return pedido
}

export function useClientesAbertos() {
  const [abertos, setAbertos] = useState(null)
  useEffect(() => { let vivo = true; consultarClientesAbertos().then(valor => vivo && setAbertos(valor)); return () => { vivo = false } }, [])
  return abertos
}
