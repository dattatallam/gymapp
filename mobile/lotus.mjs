import { supabase } from '../src/lib/supabase-browser'

export async function lotusReply(body) {
  const { data, error } = await supabase().functions.invoke('lotus-mobile', { body })
  if (error || typeof data?.text !== 'string') throw new Error('Lotus unavailable')
  return data
}
