'use client'

import Image from 'next/image'
import { useState, type FormEvent, type RefObject } from 'react'
import { accountFromUser, accountServer, setRememberSession, supabase } from '@/lib/supabase-browser'

export type Account = { name: string; email: string }

const field = 'w-full border-0 border-b border-[#f3efce3d] bg-transparent pt-2 pb-2.5 text-base text-[#f4f1df] outline-none transition-colors placeholder:text-[#f4f1df59] focus:border-[#c9eb7d]'
const label = 'grid min-w-0 grid-cols-1 gap-1 text-sm font-semibold text-[#f4f1df]'

function PasswordField({ name, autoComplete }: { name: 'password' | 'confirm'; autoComplete: 'new-password' | 'current-password' }) {
  const [visible, setVisible] = useState(false)
  const id = `account-${name}`
  const fieldLabel = name === 'confirm' ? 'Confirm password' : 'Password'

  return (
    <div className={label}>
      <label htmlFor={id}>{fieldLabel}</label>
      <div className="relative">
        <input id={id} name={name} type={visible ? 'text' : 'password'} autoComplete={autoComplete}
          required minLength={8} maxLength={128} spellCheck={false} autoCapitalize="none"
          className={`${field} min-h-11 pr-12 [&::-ms-reveal]:hidden`} />
        <button type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${fieldLabel.toLowerCase()}`}
          aria-controls={id} onClick={() => setVisible((current) => !current)}
          className={`absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg hover:text-lime ${visible ? 'text-lime' : 'text-[#e4e5d1]'}`}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
            <circle cx="12" cy="12" r="2.8" />
            {visible && <path d="m3 3 18 18" />}
          </svg>
        </button>
      </div>
    </div>
  )
}

export async function accountRequest(body: Record<string, unknown>): Promise<{ account?: Account; notice?: string } | { error: string }> {
  const { action, email, password, username, remember } = body
  try {
    const auth = supabase().auth
    if (action === 'logout') {
      const { error } = await auth.signOut({ scope: 'local' })
      if (error && error.name !== 'AuthSessionMissingError') throw error
      return {}
    }
    if (typeof password !== 'string' || !password.trim() || password.length < 8 || password.length > 128) {
      return { error: 'Enter a password of 8–128 characters.' }
    }
    const name = typeof username === 'string' ? username.trim().toLowerCase() : ''
    if (action === 'signup') {
      if (!/^[a-z0-9_.]{3,30}$/.test(name)) {
        return { error: 'Use 3–30 letters, numbers, dots, or underscores for your username.' }
      }
      const address = typeof email === 'string' ? email.trim().toLowerCase() : ''
      if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
        return { error: 'Enter a valid email address.' }
      }
    } else if (!name) {
      return { error: 'Enter your username.' }
    }
    setRememberSession(remember !== false)
    const result = await accountServer(action === 'signup' ? 'signup' : 'login', {
      username: name, password, ...(action === 'signup' ? { email } : {}),
    })
    if ('error' in result) return result
    if (!result.session) return { notice: 'Check your email for a confirmation link, then come back and log in with your username.' }
    const { data, error } = await auth.setSession(result.session)
    if (error || !data.user) return { error: 'Could not start your session. Try logging in again.' }
    return { account: accountFromUser(data.user) }
  } catch {
    return { error: 'Could not reach Supabase. Check your connection and try again.' }
  }
}

export const SIGNED_OUT_EVENT = 'stillroom:signed-out'

export default function SignInPage({ animateEntrance, logoRef, onSignedIn }: { animateEntrance: boolean; logoRef: RefObject<HTMLImageElement | null>; onSignedIn: (account: Account) => void }) {
  const [mode, setMode] = useState<'initial' | 'login' | 'signup'>('initial')
  const signup = mode === 'signup'
  const [remember, setRemember] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [logoFailed, setLogoFailed] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    const password = String(values.get('password'))
    if (signup && password !== values.get('confirm')) {
      setError('Passwords do not match.')
      return
    }
    setPending(true)
    setError('')
    setNotice('')
    const result = await accountRequest({
      action: signup ? 'signup' : 'login',
      username: String(values.get('username')).trim(),
      email: signup ? String(values.get('email')).trim() : undefined,
      password,
      remember,
    })
    setPending(false)
    if ('error' in result) setError(result.error)
    else if (result.account) onSignedIn(result.account)
    else if (result.notice) {
      setMode('login')
      setNotice(result.notice)
    }
    else setError('Could not start your session. Try logging in again.')
  }

  function switchMode(next: boolean) {
    if (next !== signup) setMode(next ? 'signup' : 'login')
    setError('')
    setNotice('')
  }

  const tab = (active: boolean) => `min-h-10 rounded-full text-sm font-bold transition-colors ${active ? 'bg-[#c9eb7d] text-[#19220f] shadow-[inset_0_1px_0_#f2ffcf]' : 'text-[#e4e5d1] hover:text-[#f4f1df]'}`

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:grid sm:grid-cols-[minmax(0,1fr)] sm:content-start sm:justify-items-center sm:p-6 md:mx-auto md:w-full md:max-w-5xl md:grid-cols-[1fr_1.25fr] md:content-center-safe md:items-center [scrollbar-width:none]">
      <div className="grid h-[clamp(5rem,26dvh,14rem)] shrink-0 place-items-center pt-[env(safe-area-inset-top)]">
        <Image unoptimized
          ref={logoRef}
          width={300} height={200}
          src={logoFailed ? '/fitness/planner-lotus.webp' : '/intro/lotus.webp'}
          alt="Stillroom"
          priority
          onError={() => setLogoFailed(true)}
          className={`lotus-glow pointer-events-none relative z-10 w-[30cqw] max-w-32 object-contain md:max-w-64 ${animateEntrance ? 'motion-safe:animate-[lotus-appear_.55s_ease-out_both]' : ''}`}
        />
      </div>
      <section aria-labelledby="sign-in-title" className={`flex flex-1 flex-col rounded-t-[2.75rem] border-t border-[#f3efce2e] bg-[radial-gradient(ellipse_at_30%_0%,#3a4a2a,transparent_60%),#141b11ee] w-full min-w-0 px-[min(9cqw,3rem)] pt-9 sm:max-w-lg sm:rounded-[2.75rem] sm:border sm:border-[#f3efce2e] pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-18px_60px_#0007] backdrop-blur-xl ${animateEntrance ? 'motion-safe:animate-[dashboard-rise_600ms_cubic-bezier(.22,.75,.23,1)_backwards]' : ''}`}>
        <h1 id="sign-in-title" tabIndex={-1} className="sr-only">{signup ? 'Sign up' : 'Login'}</h1>
        <div role="group" aria-label="Choose login or sign up" className="grid grid-cols-2 rounded-full border border-[#f3efce2e] bg-[#dcdba61f] p-1">
          <button type="button" aria-pressed={!signup} className={tab(!signup)} onClick={() => switchMode(false)}>Login</button>
          <button type="button" aria-pressed={signup} className={tab(signup)} onClick={() => switchMode(true)}>Sign up</button>
        </div>
        <form key={signup ? 'signup' : 'login'} onSubmit={submit} className="mt-9 flex flex-1 flex-col">
          <div className={`grid gap-6 ${animateEntrance || mode !== 'initial' ? 'motion-safe:animate-[dashboard-rise_420ms_ease-out_backwards]' : ''}`}>
            <label className={label}>Username<input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={signup ? 30 : 254} className={`${field} min-h-11 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c9eb7d]`} /></label>
            {signup && <label className={label}>Email<input name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required maxLength={254} className={field} /></label>}
            <PasswordField name="password" autoComplete={signup ? 'new-password' : 'current-password'} />
            {signup && <PasswordField name="confirm" autoComplete="new-password" />}
          </div>
          {error && <p role="alert" className="mt-5 text-sm text-[#ffe2cb]">{error}</p>}
          {notice && <p role="status" className="mt-5 text-sm text-[#f4f1df]">{notice}</p>}
          <button type="submit" disabled={pending} className="mt-10 min-h-13 w-full rounded-2xl border border-[#e2ffb1] bg-[#d4fa99] text-base font-bold text-[#14200e] shadow-[inset_0_1px_0_#f2ffcf,0_7px_28px_#b9ef5c25] transition-colors hover:bg-[#e5ffb8] disabled:opacity-70">
            {pending ? 'Please wait…' : signup ? 'Sign up' : 'Login'}
          </button>
          <div className="mt-auto flex items-center justify-end gap-3 pt-8">
            <span id="remember-label" className="text-sm font-semibold text-[#f4f1df]">Remember me</span>
            <button type="button" role="switch" aria-checked={remember} aria-labelledby="remember-label" onClick={() => setRemember(!remember)}
              className={`relative h-7 w-12 shrink-0 overflow-hidden rounded-full border transition-colors ${remember ? 'border-[#e2ffb1] bg-[#c9eb7d]' : 'border-[#f3efce3d] bg-[#dcdba626]'}`}>
              <span className={`absolute top-1/2 left-1 size-5 -translate-y-1/2 rounded-full shadow transition-transform ${remember ? 'translate-x-full bg-[#19220f]' : 'bg-[#f4f1df]'}`} />
            </button>
          </div>
        </form>
      </section>
    </main>
  )
}
