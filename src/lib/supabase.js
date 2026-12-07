import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// A área do dono (/dono) guarda o login numa chave própria: entrar lá não entra no site, e vice-versa.
const areaDoDono = typeof window !== 'undefined' && window.__POOLDAY_AREA === 'dono'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, areaDoDono ? { auth: { storageKey: 'poolday-dono-auth' } } : undefined)
