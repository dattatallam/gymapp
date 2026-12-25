import { lotusReply } from '../src/app/(frontend)/lotus-actions'

const headers = {
  'Access-Control-Allow-Origin': 'capacitor://localhost',
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
}
const failure = status => new Response(null, { status, headers })

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return failure(204)
  if (request.method !== 'POST') return failure(405)
  const authorization = request.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return failure(401)
  // Have the same Supabase project validate the caller before running the coach.
  const user = await fetch(Deno.env.get('SUPABASE_URL') + '/auth/v1/user', {
    headers: { authorization, apikey: Deno.env.get('SUPABASE_ANON_KEY') },
  })
  if (!user.ok || !(await user.json()).id) return failure(401)
  const input = await request.json().catch(() => null)
  if (typeof input?.input !== 'string') return failure(400)
  return Response.json(await lotusReply(input), { headers })
})
