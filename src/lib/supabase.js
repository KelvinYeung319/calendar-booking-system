import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  console.warn(
    '[supabase] 請在 .env 設定 VITE_SUPABASE_URL 與 VITE_SUPABASE_ANON_KEY'
  )
}

export const supabase = createClient(url ?? '', anonKey ?? '')
