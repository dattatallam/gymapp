'use client'

import Image from 'next/image'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import FitnessHome from './FitnessHome'
import SignInPage, { SIGNED_OUT_EVENT, type Account } from './SignInPage'
import { getAccountStatus } from '@/app/(frontend)/workout-actions'

const artwork = {
  ambient: `/intro/ambient.webp`,
  lotus: '/intro/lotus.svg',
}

const QUOTE_INDEX_KEY = 'stillroom.last-welcome-quote'
const welcomeQuotes = [
  ['Virat Kohli mindset.', 'Kumbhakarna', 'routine.'],
  ['Less bakchodi,', 'more bodybuilding.'],
  ['Bahubali ambition.', 'Biryani dedication.'],
  ['Chase gains,', 'not reels.'],
  ['Pushpa attitude.', 'Zero push-ups.'],
  ['Train harder,', 'shock relatives.'],
  ['Lift weights,', 'not excuses.'],
  ['Milkha Singh dreams.', 'Indian Railways speed.'],
  ['Sweat now,', 'flex later.'],
  ['More reps,', 'less drama.'],
  ['Hrithik Roshan goals.', 'Chole bhature discipline.'],
  ['Stop scrolling,', 'start squatting.'],
  ['Become Bahubali,', 'not Kumbhakarna.'],
  ['Build muscles,', 'confuse haters.'],
  ['Lift heavy,', 'enjoy biryani.'],
  ["Make Amma's neighbours", 'jealous.'],
] as const

function getOpeningQuoteIndex() {
  try {
    const last = window.localStorage.getItem(QUOTE_INDEX_KEY)
    if (last === null) return 0
    const index = Number(last)
    return Number.isInteger(index) && index >= 0 && index < welcomeQuotes.length
      ? (index + 1) % welcomeQuotes.length
      : 0
  } catch {
    return Math.floor(Math.random() * welcomeQuotes.length)
  }
}

const backgroundGlows = [
  {
    name: 'lime',
    classes: 'origin-top-right [--drift-x:-2%] [--drift-y:2%] bg-[radial-gradient(ellipse_60%_24%_at_91%_8%,#b4d965_0%,#a2ca573d_61%,#a2ca5700_100%)]',
  },
  {
    name: 'olive',
    classes: 'origin-left [--drift-x:2%] [--drift-y:-2%] [animation-delay:-0.667s] bg-[radial-gradient(ellipse_60%_29%_at_4%_72%,#8da845d9_0%,#748d4933_64%,#748d4900_100%),radial-gradient(ellipse_66%_30%_at_1%_43%,#828e63b3_0%,#74825b26_66%,#74825b00_100%)]',
  },
]

const INTRO_HOLD_MS = 1500
const LOTUS_LANDING_MS = 740
const primaryButton = 'inline-flex items-center justify-center gap-3 rounded-full border border-[#e2ffb1] bg-[#d4fa99] px-8 font-bold text-[#14200e] shadow-[inset_0_1px_0_#f2ffcf,0_7px_28px_#b9ef5c25] transition-colors hover:bg-[#e5ffb8]'

function ArrowIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 15 15 5M6 5h9v9" />
    </svg>
  )
}

function Lotus({ className = '' }: { className?: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? (
    <svg aria-hidden="true" viewBox="0 0 100 68" className={className} fill="#f6ffe8" stroke="#fff" strokeWidth=".7">
      <path opacity=".64" d="M50 61C26 46 30 21 50 7c20 14 24 39 0 54Z" />
      <path opacity=".54" d="M50 61C22 65 13 39 23 19c22 4 37 20 27 42Zm0 0c28 4 37-22 27-42-22 4-37 20-27 42Z" />
      <path opacity=".72" d="M50 61C29 73 8 58 6 37c20-6 40 5 44 24Zm0 0c21 12 42-3 44-24-20-6-40 5-44 24Z" />
    </svg>
  ) : <Image unoptimized width={300} height={200} src={artwork.lotus} alt="" priority className={className} onError={() => setFailed(true)} draggable={false} />
}

function prefersStillness() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
}

export default function App() {
  const [intro, setIntro] = useState<'playing' | 'leaving' | 'off'>('playing')
  const [quoteIndex, setQuoteIndex] = useState<number | null>(null)
  const [inside, setInside] = useState(false)
  const [account, setAccount] = useState<'idle' | 'checking' | 'arrived' | 'form'>('idle')
  const [user, setUser] = useState<Account | null>(null)
  const accountStatus = useRef<Promise<Account | null> | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const signInScreen = useRef<HTMLDivElement>(null)
  const signInLotus = useRef<HTMLImageElement>(null)
  const screen = useRef<HTMLDivElement>(null)

  // Keep the backdrop full size. Only the content loses space to the keyboard.
  useEffect(() => {
    const viewport = window.visualViewport
    const frame = screen.current
    if (!viewport || !frame) return
    let keyboardHeight = 0
    const align = () => {
      // WebKit can pan the visual viewport even with document scrolling locked.
      frame.style.top = frame.hasAttribute('data-keyboard') ? `${viewport.offsetTop}px` : ''
    }
    const revealField = () => {
      const field = document.activeElement
      if (frame.hasAttribute('data-keyboard') && field instanceof HTMLElement && frame.contains(field)) {
        // Reveal only the obscured part, without asking WebKit to scroll the window.
        for (let panel = field.parentElement; panel && panel !== frame; panel = panel.parentElement) {
          if (panel.scrollHeight <= panel.clientHeight || !/auto|scroll/.test(getComputedStyle(panel).overflowY)) continue
          const bounds = panel.getBoundingClientRect()
          const input = field.getBoundingClientRect()
          if (input.bottom > bounds.bottom - 20) panel.scrollTop += input.bottom - bounds.bottom + 20
          else if (input.top < bounds.top + 20) panel.scrollTop -= bounds.top + 20 - input.top
        }
      }
    }
    const resize = () => {
      const overlap = keyboardHeight || document.documentElement.clientHeight - viewport.height
      const typing = Math.abs(viewport.scale - 1) < 0.01 && overlap > 80
      frame.toggleAttribute('data-keyboard', typing)
      frame.style.paddingBottom = typing
        ? keyboardHeight ? `${keyboardHeight}px` : `max(0px, 100dvh - ${viewport.height}px)`
        : ''
      align()
    }
    // Capacitor reports the keyboard even when WKWebView keeps its full height.
    const onKeyboard = (event: Event) => {
      keyboardHeight = 'keyboardHeight' in event ? Number(event.keyboardHeight) || 0 : 0
      resize()
    }
    const keyboardEvents = ['keyboardWillShow', 'keyboardDidShow', 'keyboardWillHide', 'keyboardDidHide']
    for (const name of keyboardEvents) window.addEventListener(name, onKeyboard)
    // Wait for flex panels and navigation to finish resizing before measuring.
    const observer = new ResizeObserver(revealField)
    observer.observe(frame)
    resize()
    viewport.addEventListener('resize', resize)
    viewport.addEventListener('scroll', align)
    frame.addEventListener('focusin', revealField)
    return () => {
      for (const name of keyboardEvents) window.removeEventListener(name, onKeyboard)
      viewport.removeEventListener('resize', resize)
      viewport.removeEventListener('scroll', align)
      observer.disconnect()
      frame.removeEventListener('focusin', revealField)
    }
  }, [])
  const section = useRef<HTMLElement>(null)
  const lotusSlot = useRef<HTMLDivElement>(null)
  const welcomeLotus = useRef<HTMLDivElement>(null)
  const homeLotus = useRef<HTMLDivElement>(null)
  const lotusOrigin = useRef<DOMRect | null>(null)
  const returnFocus = useRef(false)
  const isIntro = intro === 'playing'
  const showSignIn = account === 'arrived' || account === 'form'
  const [quoteStart, quoteHighlight, quoteEnd] = welcomeQuotes[quoteIndex ?? 0]

  useEffect(() => {
    setQuoteIndex(getOpeningQuoteIndex())
    accountStatus.current = getAccountStatus().then((result) => result.account, () => null)
    // Signing out, or an expired session, sends people back to the start sign-in page.
    const signedOut = () => {
      accountStatus.current = Promise.resolve(null)
      lotusOrigin.current = null
      setUser(null)
      setInside(false)
      setAccount('form')
    }
    window.addEventListener(SIGNED_OUT_EVENT, signedOut)
    if (prefersStillness()) setIntro('off')
    return () => window.removeEventListener(SIGNED_OUT_EVENT, signedOut)
  }, [])

  useEffect(() => {
    if (quoteIndex === null) return
    try {
      window.localStorage.setItem(QUOTE_INDEX_KEY, String(quoteIndex))
    } catch {
      // The selected quote still works for this visit when storage is blocked.
    }
  }, [quoteIndex])

  useLayoutEffect(() => {
    const frame = screen.current
    const content = section.current
    const slot = lotusSlot.current
    if (inside || !frame || !content || !slot) return

    // Measure the untransformed landing slot so the same lotus can travel to it.
    const alignLotus = () => {
      const frameBounds = frame.getBoundingClientRect()
      const target = slot.getBoundingClientRect()
      if (!target.width) return
      const size = Math.min(frameBounds.width, frameBounds.height * 0.85)
      slot.style.setProperty('--intro-x', `${frameBounds.left + frameBounds.width / 2 - target.left - target.width / 2}px`)
      slot.style.setProperty('--intro-y', `${frameBounds.top + frameBounds.height / 2 - target.top - target.height / 2}px`)
      slot.style.setProperty('--intro-scale', String(size / target.width))
      slot.style.setProperty('--intro-visibility', 'visible')
    }
    alignLotus()
    const observer = new ResizeObserver(alignLotus)
    observer.observe(frame)
    observer.observe(content)
    observer.observe(slot)
    return () => observer.disconnect()
  }, [inside, showSignIn])

  useLayoutEffect(() => {
    const logo = inside ? homeLotus.current : showSignIn ? signInLotus.current : null
    const origin = lotusOrigin.current
    if (!logo || !origin || prefersStillness() || typeof logo.animate !== 'function') return
    const target = logo.getBoundingClientRect()
    if (!target.width || !target.height) return

    // Paint the new logo at the old logo's bounds, then move it into the header.
    const flight = logo.animate([
      {
        transformOrigin: 'top left',
        transform: `translate(${origin.left - target.left}px, ${origin.top - target.top}px) scale(${origin.width / target.width}, ${origin.height / target.height})`,
      },
      { transformOrigin: 'top left', transform: 'translate(0, 0) scale(1)' },
    ], { duration: 680, easing: 'cubic-bezier(.24,.78,.24,1)', fill: 'backwards' })
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const stop = () => { if (motion.matches) flight.cancel() }
    motion.addEventListener('change', stop)
    return () => {
      flight.cancel()
      motion.removeEventListener('change', stop)
    }
  }, [inside, showSignIn])

  useEffect(() => {
    if (intro === 'off') return
    const timer = window.setTimeout(() => {
      setIntro(intro === 'playing' ? 'leaving' : 'off')
    }, intro === 'playing' ? (prefersStillness() ? 1100 : INTRO_HOLD_MS) : LOTUS_LANDING_MS)
    return () => window.clearTimeout(timer)
  }, [intro])

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => {
      if (!motion.matches) return
      setIntro('off')
    }
    motion.addEventListener('change', update)
    return () => motion.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (!returnFocus.current || inside) return
    heading.current?.focus()
    returnFocus.current = false
  }, [inside])

  useEffect(() => {
    if (!inside && showSignIn) {
      signInScreen.current?.querySelector('h1')?.focus({ preventScroll: true })
    }
  }, [inside, showSignIn])

  async function begin() {
    setAccount('checking')
    const signedIn = await (accountStatus.current ?? Promise.resolve(null))
    if (signedIn) {
      setUser(signedIn)
      setAccount('idle')
      navigate(true)
    } else {
      lotusOrigin.current = welcomeLotus.current?.getBoundingClientRect() ?? null
      setAccount('arrived')
    }
  }

  function navigate(nextInside: boolean) {
    lotusOrigin.current = nextInside ? welcomeLotus.current?.getBoundingClientRect() ?? null : null
    returnFocus.current = !nextInside
    setInside(nextInside)
  }

  return (
    <div className="fixed inset-0 isolate overflow-clip bg-[#1b2517] text-cream">
      <div aria-hidden="true" className="absolute inset-0 -z-30 bg-[radial-gradient(ellipse_at_82%_0%,#739047,transparent_54%),radial-gradient(ellipse_at_8%_68%,#5b7028,transparent_65%)]" />
      <div aria-hidden="true" className="absolute inset-0 -z-20 bg-size-[100%_100%] sm:bg-cover sm:bg-center" style={{ backgroundImage: `url(${artwork.ambient})` }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-15 overflow-hidden">
        {backgroundGlows.map(({ name, classes }) => (
          <div key={name} className={`absolute -inset-[6%] opacity-[.16] blur-[24px] motion-safe:animate-[background-breathe_2s_ease-in-out_infinite] ${classes}`} />
        ))}
      </div>
      <div aria-hidden="true" className={`absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_26%,#11190c55_50%,#11190c90_80%,#11190cc4_100%)] transition-opacity duration-700 ${isIntro ? 'opacity-0' : 'opacity-100'}`} />

    <div ref={screen} data-app-screen className="group/screen absolute inset-x-0 top-0 flex h-[100dvh] w-full flex-col overflow-clip [container-type:inline-size] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {inside ? (
        <FitnessHome logoRef={homeLotus} account={user} onWelcome={() => navigate(false)} />
      ) : showSignIn ? (
        <div ref={signInScreen} className="flex min-h-0 min-w-0 flex-1 flex-col">
          <SignInPage logoRef={signInLotus} animateEntrance={account === 'form'} onSignedIn={(signedIn) => {
            accountStatus.current = Promise.resolve(signedIn)
            setUser(signedIn)
            setAccount('idle')
            navigate(true)
          }} />
        </div>
      ) : (
      <div className="flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-auto [scrollbar-width:none] px-[6cqw]">
        <div aria-hidden="true" className="h-[calc(min(3.75rem,7dvh)+env(safe-area-inset-top))] shrink-0" />

        <main className="mx-auto grid w-full max-w-4xl flex-1 items-end pt-4 sm:items-center pb-[max(clamp(2rem,8svh,4.75rem),calc(env(safe-area-inset-bottom)+1rem))]">
          <section ref={section} className="w-full min-w-0 sm:text-center">
            <div ref={lotusSlot} aria-hidden="true" className="-ml-[5cqw] aspect-3/2 w-[min(34cqw,13rem,32dvh)] sm:mx-auto">
              <div
                ref={welcomeLotus}
                className={`relative z-10 size-full motion-safe:transition-[transform] motion-safe:ease-[cubic-bezier(.24,.72,.28,1)] ${isIntro ? '[visibility:var(--intro-visibility,hidden)]' : ''}`}
                style={{
                  transform: isIntro ? 'translate(var(--intro-x, 0px), var(--intro-y, 0px)) scale(var(--intro-scale, 1))' : 'none',
                  transitionDuration: isIntro ? '0ms' : `${LOTUS_LANDING_MS}ms`,
                }}
              >
                <Lotus className={`lotus-glow size-full object-contain ${intro !== 'off' ? 'motion-safe:animate-[lotus-appear_.55s_ease-out_both]' : ''}`} />
              </div>
            </div>
            <div inert={isIntro} className={`transition-[opacity,translate] duration-500 ${isIntro ? 'opacity-0 motion-safe:translate-y-2' : 'opacity-100 motion-safe:delay-200'}`}>
            <h1 ref={heading} tabIndex={-1} className="text-balance text-[clamp(1.625rem,min(10.75cqw,9dvh),3.75rem)] leading-[1.06] font-medium tracking-[-.035em] outline-offset-8">
              {quoteStart}{' '}<span className="text-lime">{quoteHighlight}</span>{quoteEnd && ` ${quoteEnd}`}
            </h1>
            <button
              type="button"
              disabled={account === 'checking'}
              onClick={begin}
              className={`${primaryButton} mt-[clamp(1.5rem,7svh,3.75rem)] min-h-[clamp(3.5rem,16cqw,4.5rem)] w-full sm:max-w-sm text-lg disabled:opacity-80`}
            >
              {account === 'checking' ? 'Checking your account…' : <>Begin <ArrowIcon /></>}
            </button>
            </div>
          </section>
        </main>
      </div>
      )}
    </div>
    </div>
  )
}
