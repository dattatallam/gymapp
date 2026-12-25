'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Exercise } from './WorkoutPlanner'
const categories = [
  { id: 'home', label: 'At home', art: 'M5 15 16 6l11 9v11H5z M13 26v-8h6v8' },
  { id: 'travel', label: 'Travel', art: 'M5 12h22v13H5z M12 12V8h8v4 M5 17h22 M13 17v3h6v-3' },
  { id: 'dumbbell', label: 'Dumbbells only', art: 'M4 12h4v8H4z M8 9h4v14H8z M20 9h4v14h-4z M24 12h4v8h-4z M12 16h8' },
  { id: 'band', label: 'Band', art: 'M8 19 19 8a5 5 0 0 1 7 7L15 26a5 5 0 0 1-7-7Z M12 21l9-9' },
  { id: 'cardio', label: 'Cardio & HIIT', art: 'M17 4 7 18h8l-1 10 11-15h-8z' },
  { id: 'gym', label: 'Gym', art: 'M5 26V9h22v17H5z M9 9V5h14v4 M10 26v-7h12v7 M10 14h3m6 0h3' },
  { id: 'bodyweight', label: 'Bodyweight', art: 'M5 21h21l2 3H5a4 4 0 0 1-4-4V11a4 4 0 1 1 8 0v10 M25 21l2-9H9' },
  { id: 'suspension', label: 'Suspension band', art: 'M16 3v6m0 0-8 13m8-13 8 13 M5 22h6v5H5z M21 22h6v5h-6z' },
] as const
type Category = typeof categories[number]['id']

const templates = {
  push: { name: 'Push day', tags: ['gym'], moves: ['bench-press-barbell', 'overhead-press-dumbbell', 'triceps-pushdown'] },
  pull: { name: 'Pull day', tags: ['gym'], moves: ['bent-over-row-barbell', 'dumbbell-row', 'bicep-curl-dumbbell'] },
  legs: { name: 'Lower body', tags: ['gym'], moves: ['squat-barbell', 'deadlift-barbell', 'glute-bridge'] },
  pushStrength: { name: 'Push progression', tags: ['gym'], moves: ['bench-press-barbell', 'bench-press-dumbbell', 'lateral-raise-dumbbell', 'triceps-pushdown'] },
  pullStrength: { name: 'Pull progression', tags: ['gym'], moves: ['deadlift-barbell', 'bent-over-row-barbell', 'dumbbell-row', 'bicep-curl-dumbbell'] },
  legStrength: { name: 'Leg progression', tags: ['gym'], moves: ['squat-barbell', 'lunge-dumbbell', 'reverse-lunge-dumbbell', 'glute-bridge'] },
  full: { name: 'Full body', tags: ['gym'], moves: ['squat-barbell', 'bench-press-barbell', 'dumbbell-row'] },
  upper: { name: 'Upper body', tags: ['gym'], moves: ['bench-press-barbell', 'dumbbell-row', 'push-up'] },
  dumbbell: { name: 'Dumbbell full body', tags: ['home', 'dumbbell'], moves: ['squat-dumbbell', 'dumbbell-row', 'overhead-press-dumbbell'] },
  unilateral: { name: 'Single-side strength', tags: ['dumbbell'], moves: ['reverse-lunge-dumbbell', 'dumbbell-row', 'lateral-raise-dumbbell'] },
  basics: { name: 'Bodyweight basics', tags: ['home', 'travel', 'bodyweight'], moves: ['push-up', 'reverse-lunge', 'glute-bridge'] },
  core: { name: 'Core reset', tags: ['home', 'travel', 'bodyweight'], moves: ['crunch', 'bicycle-crunch', 'glute-bridge'] },
  cardio: { name: 'Low-equipment conditioning', tags: ['home', 'travel', 'cardio', 'bodyweight'], moves: ['jumping-jack', 'mountain-climber', 'high-knees'] },
  band: { name: 'Resistance band full body', tags: ['home', 'travel', 'band'], moves: ['squat-band', 'bent-over-row-band', 'glute-bridge'] },
  suspension: { name: 'Suspension fundamentals', tags: ['suspension'], moves: ['squat-suspension', 'low-row-suspension', 'chest-fly-suspension'] },
} satisfies Record<string, { name: string; tags: Category[]; moves: string[] }>
type TemplateId = keyof typeof templates

type Section = { kind: 'category'; id: Category }
type View = Section | { kind: 'routine'; id: TemplateId; parent: Section }
const panel = 'rounded-[1.25rem] border border-[#f3efce40] bg-[#242e1e] shadow-[inset_0_1px_0_#ffffff12]'
const muted = 'text-[#d5dbc4]'
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime'

function CategoryArt({ id, className }: { id: Category; className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" strokeLinecap="round" className={className}>
    <path d={categories.find((category) => category.id === id)?.art} />
  </svg>
}

function Arrow() {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m9 5 7 7-7 7" /></svg>
}

export default function ExploreRoutines({ heading, catalog, day, onBack, onAdd }: {
  heading: RefObject<HTMLHeadingElement | null>
  catalog: Exercise[]
  day: string
  onBack: () => void
  onAdd: (name: string, items: Exercise[]) => void
}) {
  const [view, setView] = useState<View | null>(null)
  const returnTarget = useRef<HTMLElement | null>(null)
  const focusId = useRef<string | null>(null)
  const changed = useRef(false)
  const section = view?.kind === 'routine' ? view.parent : view
  const category = section ? categories.find(({ id }) => id === section.id) : null
  const sessions = category ? (Object.keys(templates) as TemplateId[])
    .filter((id) => (templates[id].tags as readonly Category[]).includes(category.id)) : []
  const routine = view?.kind === 'routine' ? templates[view.id] : null
  const exercises: Exercise[] = routine?.moves.flatMap((slug) => {
    const item = catalog.find(({ referenceImage }) => referenceImage === `exercise-catalog/${slug}.webp`)
    return item ? [{ ...item, kg: 0 }] : []
  }) ?? []
  const routineName = routine?.name

  useEffect(() => {
    if (!changed.current) return
    const target = focusId.current ? document.getElementById(focusId.current) : heading.current
    target?.focus({ preventScroll: true })
    if (focusId.current) target?.scrollIntoView({ block: 'nearest' })
    else heading.current?.closest('main')?.parentElement?.scrollTo({ top: 0 })
    focusId.current = null
  }, [view, heading])

  function open(section: Section, button: HTMLElement) {
    returnTarget.current = button
    changed.current = true
    setView(section)
  }

  function back() {
    if (!view) return onBack()
    changed.current = true
    if (view.kind === 'routine') {
      focusId.current = `explore-routine-${view.id}`
      setView(view.parent)
    } else {
      focusId.current = returnTarget.current?.id ?? null
      setView(null)
    }
  }

  return (
    <div className="min-w-0 pb-2">
      <header className="relative top-[3mm] -mx-[4.3cqw] -mt-[calc(5cqw+.5rem+env(safe-area-inset-top))] mb-4 grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 px-[max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-[calc(.75rem+env(safe-area-inset-top))] pb-3 text-cream">
        <button type="button" onClick={back} aria-label={view ? 'Back to previous Explore view' : `Back to ${day} workout`} className={`${panel} ${focus} grid size-11 place-items-center rounded-full! text-lime hover:bg-[#38452a]`}>
          <svg aria-hidden="true" className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
        </button>
        <h1 ref={heading} tabIndex={-1} className="scroll-mt-4 text-center text-base leading-tight font-semibold wrap-break-word">{routineName ?? category?.label ?? 'Explore'}</h1>
      </header>

      {!view ? (
        <div className="grid gap-6">
          <section aria-labelledby="explore-categories" className="pt-[5mm]">
            <h2 id="explore-categories" className="text-xl font-extrabold tracking-tight">Routines</h2>
            <p className={`${muted} mt-1 mb-3 text-sm`}>Browse by setup or training style.</p>
            <ul className="grid grid-cols-2 gap-2.5">
              {categories.map(({ id, label }) => (
                <li key={id} className="min-w-0">
                  <button type="button" id={`explore-category-${id}`} onClick={(event) => open({ kind: 'category', id }, event.currentTarget)} className={`${panel} ${focus} relative isolate flex min-h-[5.6rem] w-full scroll-mt-16 flex-col items-start justify-between gap-1 overflow-hidden bg-[linear-gradient(145deg,#303c23,#222b1d)] p-3 text-left hover:bg-[#394831]`}>
                    <span className="max-w-full pr-1 text-sm leading-snug font-extrabold">{label}</span>
                    <CategoryArt id={id} className="size-8 self-end text-lime" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : routineName ? (
        <section className={`${panel} p-4`}>
          <p className={`${muted} text-sm`}>{exercises.length} exercises</p>
          <ol className="my-3 divide-y divide-[#f3efce33]">
            {exercises.map((exercise, index) => <li key={`${exercise.name}-${index}`} className="py-3"><span className="block text-base font-extrabold">{exercise.name}</span><span className={`${muted} text-sm`}>{exercise.prescription ?? `${exercise.sets} sets · ${exercise.reps} reps`}</span></li>)}
          </ol>
          <button type="button" disabled={!exercises.length} onClick={() => onAdd(routineName, exercises)} className={`${focus} min-h-12 w-full rounded-xl bg-[#c9eb7d] px-3 text-sm font-extrabold text-[#19220f] hover:bg-lime disabled:opacity-60`}>Add to {day} workout</button>
          <p className={`${muted} mt-3 text-sm`}>Edit the sets and add your own weights in the planner.</p>
        </section>
      ) : section && (
        <section>
          <p className={`${muted} mb-3 text-sm`}>Choose a template to see its exercises.</p>
          <ul className="grid gap-2.5">
            {sessions.map((id, index) => (
              <li key={id}><button type="button" id={`explore-routine-${id}`} onClick={() => setView({ kind: 'routine', id, parent: section })} className={`${panel} ${focus} flex min-h-16 w-full items-center gap-3 p-3 text-left hover:bg-[#303c26]`}>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#3a4c28] text-sm font-extrabold text-lime">{String(index + 1).padStart(2, '0')}</span>
                <span className="min-w-0 flex-1"><span className="block font-extrabold">{templates[id].name}</span><span className={`${muted} text-sm`}>{templates[id].moves.length} exercises</span></span>
                <span className="text-lime"><Arrow /></span>
              </button></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
