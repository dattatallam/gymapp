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
  const imagePath = name === 'lotus' ? 'intro/lotus.svg' : `fitness/${name}.webp`
  return failed ? (
    <div aria-hidden="true" className={`${className} grid place-items-center text-[#e0e9c9] ${name === 'lotus' ? '' : 'bg-[#465333]'}`}>
      <Glyph name={name === 'lotus' ? 'Lotus' : 'Workout'} size={30} />
    </div>
  ) : <Image unoptimized width={name === 'lotus' ? 300 : 216} height={216} alt="" src={`/${imagePath}`} className={name === 'lotus' ? `${className} lotus-glow` : className} onError={() => setFailed(true)} />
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
        className={`pointer-events-none ${mediaClass}`}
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

export default function FitnessHome({ onWelcome, logoRef, account, motion, onMotionChange }: {
  onWelcome: () => void
  logoRef: RefObject<HTMLDivElement | null>
  account: Account | null
  motion: string
  onMotionChange: (value: string) => void
}) {
  const [page, setPage] = useState<Page>('Home')
  const workoutPlanner = useWorkoutPlanner()
  const [unread, setUnread] = useState(true)
  const [flightOrigin, setFlightOrigin] = useState<DOMRect | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const scrollArea = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const workoutLogo = useRef<HTMLImageElement>(null)
  const flyingLotus = useRef<HTMLDivElement>(null)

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

  const coach = page === 'Home' ? lotusPropsFor(workoutPlanner) : null

  return (
    <div ref={frame} className="group/fitness pt-[env(safe-area-inset-top)] relative mx-auto flex min-h-0 w-full max-w-dashboard flex-1 flex-col wide:flex-row-reverse text-[#f4f1df]">
      <div ref={scrollArea} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain px-(--gutter) pt-2 pb-5 [scrollbar-width:none]">
      {coach ? (
        <main className="mx-auto grid min-w-0 grid-cols-1 gap-[min(4cqw,1.75rem)] md:grid-cols-[minmax(0,1.1fr)_minmax(18rem,1fr)]">
          <header className="col-span-full grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-1.5 pt-3 pb-4">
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

          <div className={`mt-[min(5dvh,1.4rem)] md:mt-0 ${homeReveal} [animation-delay:180ms]`}>
            {cards.map(({ title, label, image, page: target }) => (
              <article key={image} className={`relative flex min-h-[clamp(15rem,50svh,28rem)] w-full items-end overflow-hidden sm:min-h-[clamp(20rem,56dvh,36rem)] md:h-full rounded-[1.3rem] border border-[#e6ecc045] bg-[#283522]`}>
                <CardVideo name={image} />
                <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(0deg,#11160cf2,transparent_78%),linear-gradient(90deg,#10140c77,transparent_80%)]" />
                <div className="relative min-w-0 p-[min(3.5cqw,2.5rem)] pt-16">
                  <h2 className="mb-2 max-w-[8ch] text-[clamp(1.125rem,5.3cqw,1.42rem)] md:text-3xl wide:text-4xl leading-[1.04] font-extrabold tracking-tight">{title}</h2>
                  <button type="button" onClick={() => open(target)} className="flex min-h-11 items-center gap-2 rounded-full bg-[#f1eddb] pr-1.5 pl-3 text-sm font-extrabold text-[#232619]">
                    {label}<span className="grid size-7 place-items-center rounded-full bg-[#cce881]"><Glyph name="Play" size={14} /></span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          <section className={`${panel} min-w-0 px-[min(4cqw,2rem)] md:flex md:flex-col py-[clamp(1.25rem,6cqw,1.75rem)] ${homeReveal} [animation-delay:340ms]`}>
            <LotusAssistant inline {...coach} onOpenPlan={() => open('Workout')} />
          </section>
          <section aria-labelledby="week-overview" className={`${panel} ${homeReveal} col-span-full hidden p-5 lg:block`}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 id="week-overview" className="text-lg font-extrabold">This week</h2>
              <button type="button" className="min-h-11 rounded-full px-3 text-sm font-bold text-lime hover:bg-white/10" onClick={() => open('Workout')}>Open planner &nearr;</button>
            </div>
            <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2">
              {coach.weekPlans.map(({ dayKey, dayLabel, title, exercises }) => (
                <li key={dayKey} className="min-w-0 rounded-2xl bg-black/15 p-3">
                  <span className="block text-sm font-bold text-lime">{dayLabel}</span>
                  <span className="mt-1 block text-sm">{title || (exercises.length ? `${exercises.length} exercises` : 'Unplanned')}</span>
                </li>
              ))}
            </ol>
          </section>
        </main>
      ) : (
        page === 'Workout' ? <WorkoutPlanner heading={heading} planner={workoutPlanner} logoRef={workoutLogo} logoInFlight={Boolean(flightOrigin)} onInterruptFlight={() => setFlightOrigin(null)} /> : (
        <main key={page} className={`mx-auto max-w-reading px-1 pt-5 ${rise}`}>
          <h1 ref={heading} tabIndex={-1} className="mb-5 text-3xl font-extrabold tracking-tight">{page}</h1>
          {page === 'Notifications' && <section className={`${panel} p-4`}><h2 className="font-bold">Your exercise log is ready</h2><p className="mb-3 text-sm text-[#e4e5d1]">Add your own exercises and log active minutes as you complete them.</p><button type="button" className={action} onClick={() => open('Workout')}>Open exercise log</button></section>}
          {page === 'Profile' && <section className={`${panel} p-4`}>
            <ProfileAccount account={account} onWelcome={onWelcome} action={action} />
            <label className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-4 text-sm font-semibold">
              Background animation
              <select value={motion} onChange={event => onMotionChange(event.target.value)} className="min-h-11 rounded-xl border border-white/20 bg-[#1b2517] px-3 text-cream">
                <option value="system">Device setting</option>
                <option value="on">On</option>
                <option value="off">Off</option>
              </select>
            </label>
          </section>}
        </main>
        )
      )}
      </div>
      <div className={`mx-auto mb-[max(min(3dvh,1.4rem),env(safe-area-inset-bottom))] w-full max-w-xl shrink-0 px-[min(5.5cqw,2rem)] wide:my-auto wide:max-h-full wide:w-auto wide:overflow-y-auto wide:py-4 wide:px-4 ${rise} [animation-delay:210ms] group-data-[keyboard]/screen:hidden group-has-[[data-exercise-picker]]/fitness:invisible`}>
        <nav aria-label="Main navigation" className={`${panel} grid grid-cols-3 rounded-full! px-[min(2.5cqw,1rem)] py-1 wide:grid-cols-1 wide:gap-3 wide:rounded-3xl! wide:p-3`}>
          {tabs.map((tab) => {
            const current = page === tab || (tab === 'Home' && page === 'Notifications')
            return <button key={tab} type="button" aria-label={tab} aria-current={current ? 'page' : undefined} onClick={() => open(tab)} className={`grid min-h-[clamp(44px,13cqw,52px)] place-items-center wide:flex wide:gap-3 wide:px-4 rounded-full hover:bg-white/10 sm:flex sm:items-center sm:justify-center sm:gap-2 wide:justify-start ${page === 'Workout' && current ? 'bg-[#202713] text-[#cee982]' : ''}`}>
              <span className={`grid size-9 place-items-center rounded-full ${current && page !== 'Workout' ? 'bg-[#cce881] text-[#202816]' : ''}`}><Glyph name={tab} size={23} /></span><span className="hidden text-sm font-bold sm:block">{tab}</span>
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
