import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL || 'https://lrnatqjslqiebkpftllz.supabase.co'
const key =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_1o9fg9lffg2bvnGGDwb4QA_sGjweur2'

export const supabase = createClient(url, key)
