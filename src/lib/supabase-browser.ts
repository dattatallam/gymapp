import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { projectId, publicAnonKey } from '../../utils/supabase/info'

// Supabase is called from the browser; RLS on stillroom_workouts limits each user to their own rows.
const REMEMBER_KEY = 'stillroom.remember-session'

function store(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try {
    return window[kind]
  } catch {
    return null
  }
}

const memory = new Map<string, string>()
const sessionStorageAdapter = {
  getItem: (key: string) => store('sessionStorage')?.getItem(key) ?? store('localStorage')?.getItem(key) ?? memory.get(key) ?? null,
  setItem: (key: string, value: string) => {
    const remember = store('localStorage')?.getItem(REMEMBER_KEY) !== '0'
    const target = store(remember ? 'localStorage' : 'sessionStorage')
    try {
      if (!target) throw new Error('Storage unavailable')
      target.setItem(key, value)
      store(remember ? 'sessionStorage' : 'localStorage')?.removeItem(key)
    } catch {
      memory.set(key, value)
    }
  },
  removeItem: (key: string) => {
    memory.delete(key)
    try { store('localStorage')?.removeItem(key) } catch {}
    try { store('sessionStorage')?.removeItem(key) } catch {}
  },
}

let client: SupabaseClient | null = null

export function supabase() {
  client ??= createClient(`https://${projectId}.supabase.co`, publicAnonKey, {
    auth: { storage: sessionStorageAdapter, storageKey: 'stillroom-auth', persistSession: true, autoRefreshToken: true },
  })
  return client
}

export function setRememberSession(remember: boolean) {
  try { store('localStorage')?.setItem(REMEMBER_KEY, remember ? '1' : '0') } catch {}
}

export async function currentUser() {
  const { data, error } = await supabase().auth.getSession()
  if (error) throw error
  return data.session?.user ?? null
}

export function accountFromUser(user: User) {
  const email = user.email ?? ''
  const name = user.user_metadata?.display_name
  return { email, name: typeof name === 'string' && name ? name.slice(0, 40) : email.split('@')[0] }
}

type SessionTokens = { access_token: string; refresh_token: string }

// Username sign-up/login runs in the Supabase server function (supabase/functions/server).
export async function accountServer(route: 'signup' | 'login', body: Record<string, unknown>):
  Promise<{ session: SessionTokens | null } | { error: string }> {
  let response: Response
  try {
    response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-4fee075c/${route}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${publicAnonKey}` },
      body: JSON.stringify(body),
    })
  } catch {
    // A missing function answers without CORS headers, so the browser reports a network error.
    return { error: 'Could not reach the sign-in service. If the Supabase function is not deployed yet, deploy it from Make settings.' }
  }
  const result = await response.json().catch(() => null)
  if (response.status === 404 && result?.code === 'NOT_FOUND') {
    return { error: 'Username sign-in is not deployed yet. Deploy the Supabase function from Make settings.' }
  }
  if (!response.ok) return { error: typeof result?.error === 'string' ? result.error : 'Please try again.' }
  return { session: result?.session ?? null }
}
