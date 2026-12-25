import Image from 'next/image'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import WorkoutPlanner, { lotusPropsFor, useWorkoutPlanner } from './WorkoutPlanner'
import LotusAssistant from './LotusAssistant'
import { accountRequest, SIGNED_OUT_EVENT, type Account } from './SignInPage'

const paths = {
  Home: 'm3 10 9-7 9 7v10h-6v-6H9v6H3z',
  Workout: 'M2 10v4m4-7v10m12-10v10m4-7v4M6 12h12',
  Profile: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2z',
  Bell: 'M18 9a6 6 0 0 0-12 0v5l-2 3h16l-2-3zm-8 11h4',
  Play: 'm9 5 11 7-11 7z',
  Lotus: 'M12 20C5 21 2 16 2 11c5-1 9 3 10 9Zm0 0c7 1 10-4 10-9-5-1-9 3-10 9Zm0 0c-5-5-5-11 0-16 5 5 5 11 0 16Z',
}
const tabs = ['Home', 'Workout', 'Profile'] as const
type Page = typeof tabs[number] | 'Notifications'
const panel = 'rounded-[1.25rem] border border-[#e6ecc02b] bg-[#e1e5b81a] shadow-[inset_0_1px_1px_#f1f5d012] backdrop-blur-xl'
const action = 'inline-flex min-h-11 items-center justify-center rounded-full bg-[#cce881] px-4 text-sm font-bold text-[#1d2513] hover:bg-[#def6a4]'
const rise = 'motion-safe:animate-[dashboard-rise_480ms_cubic-bezier(.22,.75,.23,1)_backwards]'
const homeReveal = 'motion-safe:animate-[home-rise_950ms_cubic-bezier(.22,.65,.28,1)_backwards]'
const cards = [
  { title: 'Start Your Workout', label: 'Start Workout', image: 'workout', page: 'Workout' },
] as const

function Glyph({ name, size = 21 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" className={name === 'Lotus' ? 'lotus-glow' : undefined} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}

function Photo({ name, className }: { name: string; className: string }) {
  const [failed, setFailed] = useState(false)
  const imagePath = name === 'lotus' ? 'intro/lotus.webp' : `fitness/${name}.webp`
  return failed ? (
    <div aria-hidden="true" className={`${className} grid place-items-center bg-[#465333] text-[#e0e9c9]`}>
      <Glyph name={name === 'lotus' ? 'Lotus' : name === 'avatar' ? 'Profile' : 'Workout'} size={30} />
    </div>
  ) : <Image width={name === 'lotus' ? 300 : 216} height={216} alt="" src={`/${imagePath}`} className={name === 'lotus' ? `${className} lotus-glow` : className} onError={() => setFailed(true)} />
}

function CardVideo({ name }: { name: 'workout' }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [playChoice, setPlayChoice] = useState<boolean | null>(null)
  const mediaClass = 'absolute inset-0 size-full object-cover object-center'
  const visibleThreshold = 0.25

  useEffect(() => {
    const video = videoRef.current
    if (!video || failed) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    let visible = false
    const syncPlayback = () => {
      if (visible && !document.hidden && (playChoice ?? (!motion.matches && !saveData))) {
        void video.play().catch(() => setPlaying(false))
      } else {
        video.pause()
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= visibleThreshold
      syncPlayback()
    }, { threshold: [0, visibleThreshold] })
    observer.observe(video)
    motion.addEventListener('change', syncPlayback)
    document.addEventListener('visibilitychange', syncPlayback)
    return () => {
      observer.disconnect()
      motion.removeEventListener('change', syncPlayback)
      document.removeEventListener('visibilitychange', syncPlayback)
    }
  }, [failed, playChoice, visibleThreshold])

  if (failed) return <Photo name={name} className={mediaClass} />
  return (
    <>
      <video
        ref={videoRef}
        src={`/fitness/${name}.mp4`}
        poster={`/fitness/${name}-poster.webp`}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        className={`pointer-events-none ${mediaClass} scale-105`}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
      />
      <button
        type="button"
        aria-label={`${playing ? 'Pause' : 'Play'} ${name} video`}
        onClick={() => {
          setPlayChoice(!playing)
          if (playing) videoRef.current?.pause()
          else void videoRef.current?.play().catch(() => setPlaying(false))
        }}
        className="absolute top-2.5 right-2.5 z-10 grid size-11 place-items-center rounded-full border border-white/25 bg-[#151913]/80 text-white hover:bg-[#303b27]"
      >
        {playing ? <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3v14H7zm7 0h3v14h-3z" /></svg> : <Glyph name="Play" size={18} />}
      </button>
    </>
  )
}

function Activity({ minutes, calories }: { minutes: number; calories: number }) {
  const metrics = [
    { name: 'Steps', value: '6,842 / 10,000', color: '#cee982', progress: .6842, radius: 51 },
    { name: 'Calories', value: `${calories.toLocaleString('en-US')} kcal`, color: '#ffdc73', progress: calories / 2000, radius: 38 },
    { name: 'Active', value: `${minutes} min`, color: '#adb9f4', progress: minutes / 60, radius: 26 },
  ]
  return (
    <section aria-label="Activity summary" className={`${panel} grid grid-cols-[1fr_.96fr] items-center gap-4 p-[5cqw]`}>
      <svg aria-hidden="true" viewBox="0 0 114 114" className="block w-full overflow-visible">
        {metrics.map(({ name, color, progress, radius }) => (
          <g key={name} transform="rotate(-90 57 57)">
            <circle cx="57" cy="57" r={radius} fill="none" stroke="#e3eab9" strokeOpacity=".14" strokeWidth="6" />
            <circle cx="57" cy="57" r={radius} fill="none" stroke={color} strokeWidth="6" pathLength="100" strokeDasharray={`${Math.min(progress, .999) * 100} 100`} strokeLinecap="round" />
          </g>
        ))}
      </svg>
      <dl className="space-y-1.5">
        {metrics.map(({ name, value, color }) => (
          <div key={name} className="grid grid-cols-[auto_1fr] gap-x-2.5">
            <span aria-hidden="true" className="mt-1.5 size-3 rounded-full" style={{ backgroundColor: color }} />
            <div className="flex flex-col-reverse"><dt className="text-sm leading-tight text-[#e0e2d0]">{name}</dt><dd className="text-sm font-bold leading-tight text-[#fbfaed]">{value}</dd></div>
          </div>
        ))}
      </dl>
    </section>
  )
}

function ProfileAccount({ account, onWelcome, action }: { account: Account | null; onWelcome: () => void; action: string }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  return (
    <>
      <h2 className="font-bold wrap-break-word">{account?.name || 'Your account'}</h2>
      <p className="mb-3 text-sm wrap-break-word text-[#e4e5d1]">{account?.email ?? 'Signed in'}</p>
      {error && <p role="alert" className="mb-3 text-sm text-[#ffe2cb]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={action} onClick={onWelcome}>Back to welcome</button>
        <button type="button" className={action} disabled={pending} onClick={async () => {
          setPending(true)
          setError('')
          const result = await accountRequest({ action: 'logout' })
          setPending(false)
          if ('error' in result) setError(result.error)
          else window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
        }}>{pending ? 'Signing out…' : 'Sign out'}</button>
      </div>
    </>
  )
}

export default function FitnessHome({ onWelcome, logoRef, account }: { onWelcome: () => void; logoRef: RefObject<HTMLDivElement | null>; account: Account | null }) {
  const [page, setPage] = useState<Page>('Home')
  const workoutPlanner = useWorkoutPlanner()
  const [unread, setUnread] = useState(true)
  const [flightOrigin, setFlightOrigin] = useState<DOMRect | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const scrollArea = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const workoutLogo = useRef<HTMLImageElement>(null)
  const flyingLotus = useRef<HTMLDivElement>(null)
  const minutes = 43
  const calories = 1350

  useEffect(() => {
    scrollArea.current?.scrollTo({ top: 0 })
  }, [page])

  useEffect(() => {
    if (!flightOrigin) heading.current?.focus({ preventScroll: true })
  }, [page, flightOrigin])

  useLayoutEffect(() => {
    if (page !== 'Workout' || !flightOrigin) return
    const overlay = flyingLotus.current
    const shell = frame.current
    const target = workoutLogo.current
    if (!overlay || !shell || !target) {
      setFlightOrigin(null)
      return
    }
    scrollArea.current?.scrollTo({ top: 0 })
    const bounds = shell.getBoundingClientRect()
    const landing = target.getBoundingClientRect()
    const { width, height } = flightOrigin
    const sourceY = Math.max(4, flightOrigin.top - bounds.top)
    const sourceVisible = flightOrigin.top >= bounds.top
    const source = `translate(${flightOrigin.left - bounds.left}px, ${sourceY}px) scale(1)`
    const center = `translate(${(bounds.width - width) / 2}px, ${(bounds.height - height) / 2}px) scale(3.1)`
    const end = `translate(${landing.left - bounds.left}px, ${landing.top - bounds.top}px) scale(${landing.width / width}, ${landing.height / height})`
    const glow = (strength: number, blur: number) => `drop-shadow(0 0 ${blur}px rgb(220 255 164 / ${strength}))`
    const flight = overlay.animate([
      { transform: source, filter: glow(0, 0), opacity: sourceVisible ? 1 : 0, easing: 'ease-out' },
      { offset: .15, transform: source, filter: glow(.8, 12), opacity: 1, easing: 'cubic-bezier(.35,0,.25,1)' },
      { offset: .54, transform: center, filter: glow(.85, 19), opacity: 1, easing: 'cubic-bezier(.42,0,.25,1)' },
      { transform: end, filter: glow(0, 0), opacity: 1 },
    ], { duration: 1550, fill: 'both' })

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finish = () => setFlightOrigin(null)
    const onMotionChange = () => { if (motion.matches) finish() }
    flight.onfinish = finish
    motion.addEventListener('change', onMotionChange)
    window.addEventListener('resize', finish)
    return () => {
      flight.onfinish = null
      flight.cancel()
      motion.removeEventListener('change', onMotionChange)
      window.removeEventListener('resize', finish)
    }
  }, [flightOrigin, page])

  function open(next: Page) {
    if (next !== page) {
      const origin = page === 'Home' && next === 'Workout' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? logoRef.current?.getBoundingClientRect()
        : null
      setFlightOrigin(origin && origin.width && origin.height ? origin : null)
    }
    if (next === 'Notifications') setUnread(false)
    setPage(next)
  }

  return (
    <div ref={frame} className="group/fitness relative flex min-h-0 min-w-0 flex-1 flex-col text-[#f4f1df]">
      <div ref={scrollArea} className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-[3cqw] pt-[calc(.5rem+env(safe-area-inset-top))] pb-5 [scrollbar-width:none]">
      {page === 'Home' ? (
        <main className="min-w-0">
          <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-1.5 pt-3 pb-4">
            <div className="grid size-[clamp(44px,14cqw,55px)] shrink-0 place-items-center">
              <div ref={logoRef} className="pointer-events-none relative z-10 aspect-3/2 w-full">
                <Photo name="lotus" className="size-full object-contain" />
              </div>
            </div>
            <h1 ref={heading} tabIndex={-1} className={`text-center text-xl leading-tight font-extrabold tracking-tight ${homeReveal}`}>Lotus ai</h1>
            <button type="button" onClick={() => open('Notifications')} aria-label={unread ? 'Notifications, one unread' : 'Notifications'} className={`relative grid size-12 place-items-center justify-self-end rounded-full ${panel} ${homeReveal}`}>
              <Glyph name="Bell" />
              {unread && <span aria-hidden="true" className="absolute top-3 right-3 size-2 rounded-full bg-[#cce881]" />}
            </button>
          </header>

          <div className={`mt-[10mm] ${homeReveal} [animation-delay:180ms]`}>
            {cards.map(({ title, label, image, page: target }) => (
              <article key={image} className={`relative h-[min(50svh,422px)] w-full overflow-hidden rounded-[1.3rem] border border-[#e6ecc045] bg-[#283522]`}>
                <CardVideo name={image} />
                <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(0deg,#11160cf2,transparent_78%),linear-gradient(90deg,#10140c77,transparent_80%)]" />
                <div className="absolute inset-x-0 bottom-0 p-[3.5cqw]">
                  <h2 className="mb-2 max-w-[8ch] text-[clamp(1.125rem,5.3cqw,1.42rem)] leading-[1.04] font-extrabold tracking-tight">{title}</h2>
                  <button type="button" onClick={() => open(target)} className="flex min-h-11 items-center gap-2 rounded-full bg-[#f1eddb] pr-1.5 pl-3 text-sm font-extrabold whitespace-nowrap text-[#232619]">
                    {label}<span className="grid size-7 place-items-center rounded-full bg-[#cce881]"><Glyph name="Play" size={14} /></span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          <section className={`${panel} mt-[4cqw] px-[4cqw] py-[clamp(1.25rem,6cqw,1.75rem)] ${homeReveal} [animation-delay:340ms]`}>
            <LotusAssistant inline {...lotusPropsFor(workoutPlanner)} onOpenPlan={() => open('Workout')} />
          </section>
          <div className={`mt-[4cqw] ${homeReveal} [animation-delay:500ms]`}><Activity minutes={minutes} calories={calories} /></div>
        </main>
      ) : (
        page === 'Workout' ? <WorkoutPlanner heading={heading} planner={workoutPlanner} logoRef={workoutLogo} logoInFlight={Boolean(flightOrigin)} onInterruptFlight={() => setFlightOrigin(null)} /> : (
        <main key={page} className={`px-1 pt-5 ${rise}`}>
          <h1 ref={heading} tabIndex={-1} className="mb-5 text-3xl font-extrabold tracking-tight">{page}</h1>
          {page === 'Notifications' && <section className={`${panel} p-4`}><h2 className="font-bold">Your exercise log is ready</h2><p className="mb-3 text-sm text-[#e4e5d1]">Add your own exercises and log active minutes as you complete them.</p><button type="button" className={action} onClick={() => open('Workout')}>Open exercise log</button></section>}
          {page === 'Profile' && <section className={`${panel} p-4`}><Photo name="avatar" className="mb-3 size-16 rounded-full object-cover" /><ProfileAccount account={account} onWelcome={onWelcome} action={action} /></section>}
        </main>
        )
      )}
      </div>
      <div className={`mb-[6mm] shrink-0 px-[5.5cqw] ${rise} [animation-delay:210ms] group-has-[[data-exercise-picker]]/fitness:invisible`}>
        <nav aria-label="Main navigation" className={`${panel} grid grid-cols-3 rounded-full! px-[2.5cqw] pt-1 pb-[max(.25rem,env(safe-area-inset-bottom))]`}>
          {tabs.map((tab) => {
            const current = page === tab || (tab === 'Home' && page === 'Notifications')
            return <button key={tab} type="button" aria-label={tab} aria-current={current ? 'page' : undefined} onClick={() => open(tab)} className={`grid min-h-[clamp(44px,13cqw,52px)] place-items-center rounded-full hover:bg-white/10 ${page === 'Workout' && current ? 'bg-[#202713] text-[#cee982]' : ''}`}>
              <span className={`grid size-9 place-items-center rounded-full ${current && page !== 'Workout' ? 'bg-[#cce881] text-[#202816]' : ''}`}><Glyph name={tab} size={23} /></span>
            </button>
          })}
        </nav>
      </div>
      {flightOrigin && (
        <div ref={flyingLotus} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 z-30 origin-center"
          style={{ width: flightOrigin.width, height: flightOrigin.height }}>
          <Photo name="lotus" className="size-full object-contain" />
        </div>
      )}
    </div>
  )
}
