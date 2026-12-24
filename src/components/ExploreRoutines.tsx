'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Exercise } from './WorkoutPlanner'
import programs from './explore-programs.json'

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

const goalGroups = [
  { label: 'Gain muscle', pattern: /muscle|powerbuilding/i, art: 'M26 24H10a6 6 0 0 1-5-8l5-9c2-3 8-2 8 2l-4 1-1 7c5-4 8-3 10 0l4-2' },
  { label: 'Strength', pattern: /strength|powerlifting|powerbuilding/i, art: 'M6 27V7m20 20V7M4 7h24M8 12h16M5 27h22m-15 0v-7h8v7M10 10v4m12-4v4' },
  { label: 'Conditioning', pattern: /conditioning|fitness|endurance/i, art: 'M17 4 7 18h8l-1 10 11-15h-8z' },
] as const
const filters = [
  { key: 'level', label: 'Level', options: [...new Set(programs.flatMap(({ levels }) => levels))] },
  { key: 'goal', label: 'Goal', options: goalGroups.map(({ label }) => label) },
  { key: 'gear', label: 'Equipment', options: ['Gym', 'Dumbbells', 'None'] },
] as const
type FilterKey = typeof filters[number]['key']
const emptyFilters = { level: '', goal: '', gear: '' }
type FilterSelection = typeof emptyFilters
const matchesFilters = (program: typeof programs[number], selection: FilterSelection) =>
  (!selection.level || program.levels.includes(selection.level))
  && (!selection.goal || goalGroups.some(({ label, pattern }) => label === selection.goal && pattern.test(program.goal)))
  // "None" covers every equipment-free plan, including boxing and calisthenics.
  && (!selection.gear || (selection.gear === 'None' ? !['Gym', 'Dumbbells'].includes(program.gear) : program.gear === selection.gear))
const gearArt: Record<string, Category> = { Gym: 'gym', Dumbbells: 'dumbbell', 'No training equipment': 'bodyweight', Boxing: 'cardio', Calisthenics: 'bodyweight' }
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const progression = [
  'Start with a comfortable load and about three reps in reserve. Do fewer sets if needed.',
  'Keep the same load and add a rep within the range only if technique stays sound.',
  'Once all sets reach the top of the range with two to three reps in reserve, increase by the smallest available load and return to the lower target. For bodyweight, add reps or use a slightly harder safe variation.',
  'Reduce working sets by roughly 25–40% and use an easy load or variation. Repeat the block if recovered.',
]

type Section = { kind: 'program'; index: number } | { kind: 'category'; id: Category }
type View = Section
  | { kind: 'routine'; id: TemplateId; parent: Extract<Section, { kind: 'category' }> }
  | { kind: 'session'; id: string; parent: Extract<Section, { kind: 'program' }> }
const panel = 'rounded-[1.25rem] border border-[#f3efce40] bg-[#242e1e] shadow-[inset_0_1px_0_#ffffff12]'
const muted = 'text-[#d5dbc4]'
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime'
const filterFill = (selected: boolean) => selected ? 'border-[#b7d57d] bg-[#344623] text-lime' : 'border-[#f3efce40] bg-[#2b3522] text-cream'

function CategoryArt({ id, className }: { id: Category; className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" strokeLinecap="round" className={className}>
    <path d={categories.find((category) => category.id === id)?.art} />
  </svg>
}

function FilterTileArt({ group, option, index }: { group: FilterKey; option: string; index: number }) {
  if (group === 'gear') return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="size-7 text-lime" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={{
        Gym: 'M8 6h16M16 6v4m-5 0h10v3H11zm5 3v8m-6 0h12v3H10zm-2 7h16',
        Dumbbells: 'M5 12v8m4-11v14m0-7h14m0-7v14m4-11v8',
      }[option] ?? 'M16 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-7 4 7 2 7-2M16 15v5m-3 8 3-8 3 8'} />
    </svg>
  )
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className="size-7 text-lime" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {group === 'level' ? [9, 15, 22].map((height, bar) => (
        <rect key={height} x={5 + bar * 8} y={27 - height} width="5" height={height} rx="1.2" fill={bar <= index ? 'currentColor' : 'none'} />
      )) : <path d={goalGroups.find(({ label }) => label === option)?.art} />}
    </svg>
  )
}

function ProgramFilterSheet({ dialog, draft, onChange, onClear, onApply, onClose }: {
  dialog: RefObject<HTMLDialogElement | null>
  draft: FilterSelection
  onChange: (key: FilterKey, value: string) => void
  onClear: () => void
  onApply: () => void
  onClose: () => void
}) {
  const count = programs.filter((program) => matchesFilters(program, draft)).length
  const resultLabel = `${count} ${count === 1 ? 'result' : 'results'}`
  return (
    <dialog ref={dialog} id="explore-program-filters" aria-labelledby="explore-filters-title" onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}
      className="fixed inset-x-0 top-auto bottom-0 z-[100] mx-auto my-0 w-full max-w-none overflow-hidden rounded-t-[1.75rem] border border-[#f3efce40] bg-[#202919] p-0 text-cream shadow-2xl backdrop:bg-[#10160f]/65 sm:bottom-[max(1.5rem,calc((100svh-844px)/2))] sm:max-w-[390px]">
      <div className="flex max-h-[min(47rem,94dvh)] min-h-0 flex-col sm:max-h-[min(47rem,calc(100svh-4rem))]">
        <header className="relative shrink-0 border-b border-[#f3efce28] px-14 pt-3 pb-4 text-center">
          <span aria-hidden="true" className="mx-auto mb-3 block h-1 w-11 rounded-full bg-[#9da78b]" />
          <h2 id="explore-filters-title" className="text-lg font-bold">Filters</h2>
          <button type="button" aria-label="Close filters" onClick={() => dialog.current?.close()} className={`${focus} absolute inset-y-0 right-2 my-auto grid size-11 place-items-center rounded-full text-cream hover:bg-[#38452a]`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-y-contain">
          {filters.map(({ key, label, options }) => (
            <section key={key} aria-labelledby={`explore-filters-${key}`} className="border-b border-[#f3efce28] px-4 py-4 last:border-0">
              <h3 id={`explore-filters-${key}`} className="mb-3 text-base font-bold">{label}</h3>
              <div className="grid grid-cols-3 gap-2">
                {options.map((option, index) => {
                  const selected = draft[key] === option
                  return (
                    <button type="button" key={option} aria-pressed={selected} onClick={() => onChange(key, selected ? '' : option)}
                      className={`${focus} ${filterFill(selected)} relative flex min-h-22 min-w-0 flex-col items-start justify-between gap-2 rounded-2xl border p-2.5 text-left text-sm leading-tight font-semibold wrap-break-word hover:bg-[#394831]`}>
                      <FilterTileArt group={key} option={option} index={index} />
                      <span>{option === 'No training equipment' ? 'None' : option}</span>
                      {selected && <svg aria-hidden="true" viewBox="0 0 16 16" className="absolute top-2 right-2 size-4 text-lime" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m3 8 3 3 7-7" /></svg>}
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
        <footer className="grid shrink-0 grid-cols-2 gap-3 border-t border-[#f3efce28] bg-[#202919] px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={onClear} disabled={!Object.values(draft).some(Boolean)} className={`${focus} ${filterFill(false)} min-h-11 rounded-xl border px-2 py-2 text-sm font-bold hover:bg-[#394831] disabled:text-[#bfc7ad]`}>Clear filters</button>
          <button type="button" onClick={onApply} className={`${focus} min-h-11 rounded-xl bg-[#c9eb7d] px-2 py-2 text-sm font-extrabold text-[#19220f] hover:bg-lime`}>Show {resultLabel}</button>
          <span role="status" className="sr-only">{resultLabel}</span>
        </footer>
      </div>
    </dialog>
  )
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
  const [selection, setSelection] = useState(emptyFilters)
  const [filterDraft, setFilterDraft] = useState(emptyFilters)
  const [showAll, setShowAll] = useState(false)
  const [view, setView] = useState<View | null>(null)
  const filterButton = useRef<HTMLButtonElement>(null)
  const filterDialog = useRef<HTMLDialogElement>(null)
  const [quickKey, setQuickKey] = useState<FilterKey>('level')
  const quickDialog = useRef<HTMLDialogElement>(null)
  const quickButtons = useRef<Partial<Record<FilterKey, HTMLButtonElement | null>>>({})
  const quickFilter = filters.find(({ key }) => key === quickKey) ?? filters[0]
  const returnTarget = useRef<HTMLElement | null>(null)
  const focusId = useRef<string | null>(null)
  const changed = useRef(false)
  const matches = programs.map((program, index) => ({ program, index }))
    .filter(({ program }) => matchesFilters(program, selection))
  const activeCount = filters.filter(({ key }) => selection[key]).length
  const section = view?.kind === 'routine' || view?.kind === 'session' ? view.parent : view
  const program = section?.kind === 'program' ? programs[section.index] : null
  const category = section?.kind === 'category' ? categories.find(({ id }) => id === section.id) : null
  const sessions = category ? (Object.keys(templates) as TemplateId[])
    .filter((id) => (templates[id].tags as readonly Category[]).includes(category.id)) : []
  const routine = view?.kind === 'routine' ? templates[view.id] : null
  const programSession = view?.kind === 'session' ? program?.sessions.find(({ day }) => day === view.id) : null
  const exercises: Exercise[] = programSession ? programSession.moves.map((move) => {
    const item = catalog.find(({ name }) => name === move.name)
    const timed = /\b(?:s|min)\b/.test(move.target)
    const prescription = [
      `${move.sets} ${timed ? 'timed sets' : 'sets'} × ${move.target}${timed || move.target.includes('/') ? '' : ' reps'}`,
      move.rest !== null ? `Rest ${move.rest}s between sets` : '',
      'note' in move ? move.note : '',
    ].filter(Boolean).join(' · ')
    return { image: '', equipment: program?.gear ?? '', muscle: '', ...item, name: move.name, kg: 0, sets: move.sets, reps: timed ? '' : move.target.split(' ')[0], prescription }
  }) : routine?.moves.flatMap((slug) => {
    const item = catalog.find(({ referenceImage }) => referenceImage === `exercise-catalog/${slug}.webp`)
    return item ? [{ ...item, kg: 0 }] : []
  }) ?? []
  const routineName = programSession?.name ?? routine?.name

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
    if (view.kind === 'routine' || view.kind === 'session') {
      focusId.current = `explore-routine-${view.id}`
      setView(view.parent)
    } else {
      focusId.current = returnTarget.current?.id ?? null
      setView(null)
    }
  }

  function filter(key: FilterKey, value: string) {
    setSelection((current) => ({ ...current, [key]: value }))
    setShowAll(false)
  }

  function resetFilters() {
    setSelection(emptyFilters)
    setShowAll(false)
  }

  function openFilters() {
    setFilterDraft(selection)
    filterDialog.current?.showModal()
  }

  return (
    <div className="min-w-0 pb-2">
      <header className="relative top-[3mm] -mx-[4.3cqw] -mt-[calc(5cqw+.5rem+env(safe-area-inset-top))] mb-4 grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 px-[max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-[calc(.75rem+env(safe-area-inset-top))] pb-3 text-cream">
        <button type="button" onClick={back} aria-label={view ? 'Back to previous Explore view' : `Back to ${day} workout`} className={`${panel} ${focus} grid size-11 place-items-center rounded-full! text-lime hover:bg-[#38452a]`}>
          <svg aria-hidden="true" className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
        </button>
        <h1 ref={heading} tabIndex={-1} className="scroll-mt-4 text-center text-base leading-tight font-semibold wrap-break-word">{routineName ?? program?.name ?? category?.label ?? 'Explore'}</h1>
      </header>

      {!view ? (
        <div className="grid gap-6">
          <section aria-labelledby="explore-programs" className="min-w-0">
            <div className="mb-3 flex items-baseline justify-between gap-2 pt-[5mm]">
              <h2 id="explore-programs" className="text-xl font-extrabold tracking-tight">Programs</h2>
              <span role="status" className={`${muted} text-sm`}>{matches.length} {matches.length === 1 ? 'program' : 'programs'}</span>
            </div>
            <div className="-mx-[4.3cqw] mb-3 flex gap-2 overflow-x-auto overscroll-x-contain px-[4.3cqw] py-0.5 [scrollbar-width:none]">
              <button type="button" ref={filterButton} aria-haspopup="dialog" aria-controls="explore-program-filters" onClick={openFilters}
                className={`${focus} ${filterFill(activeCount > 0)} flex min-h-[calc(2.75rem+2mm)] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-[calc(0.75rem+2mm)] text-sm font-bold hover:bg-[#394831]`}>
                <svg aria-hidden="true" className="size-[18px] shrink-0 text-lime" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M3 7h3m6 0h9M3 17h9m6 0h3" /><circle cx="9" cy="7" r="3" /><circle cx="15" cy="17" r="3" /></svg>
                Filters
                {activeCount > 0 && <span className="grid size-[18px] place-items-center rounded-full bg-lime text-xs leading-none text-[#19220f]">{activeCount}<span className="sr-only"> active</span></span>}
              </button>
              {filters.map(({ key, label }) => (
              <button type="button" key={key} ref={(button) => { quickButtons.current[key] = button }} aria-haspopup="dialog" aria-controls="explore-quick-sheet" aria-label={`${label}${selection[key] ? `: ${selection[key]}` : ''}`}
                onClick={() => { setQuickKey(key); quickDialog.current?.showModal() }}
                className={`${focus} ${filterFill(Boolean(selection[key]))} flex min-h-[calc(2.75rem+2mm)] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border px-[calc(0.75rem+2mm)] text-sm font-bold hover:bg-[#394831]`}>
                <span>{selection[key] || label}</span>
                <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3 shrink-0 text-lime" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m3 6 5 5 5-5" /></svg>
              </button>
              ))}
            </div>
            <dialog ref={quickDialog} id="explore-quick-sheet" aria-labelledby="explore-quick-title" onClose={() => quickButtons.current[quickKey]?.focus({ preventScroll: true })}
              onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}
              className="fixed inset-x-0 top-auto bottom-0 z-[100] mx-auto my-0 w-full max-w-none overflow-hidden rounded-t-[1.75rem] border border-[#f3efce40] bg-[#202919] p-0 text-cream shadow-2xl backdrop:bg-[#10160f]/65 sm:bottom-[max(1.5rem,calc((100svh-844px)/2))] sm:max-w-[390px]">
              <header className="border-b border-[#f3efce28] px-14 pt-3 pb-4 text-center">
                <span aria-hidden="true" className="mx-auto mb-3 block h-1 w-11 rounded-full bg-[#9da78b]" />
                <h2 id="explore-quick-title" className="text-lg font-bold">{quickFilter.label}</h2>
              </header>
              <div className="grid grid-cols-3 gap-2 px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                {quickFilter.options.map((option, index) => {
                  const selected = selection[quickKey] === option
                  return (
                    <button type="button" key={option} aria-pressed={selected} onClick={() => { filter(quickKey, selected ? '' : option); quickDialog.current?.close() }}
                      className={`${focus} ${filterFill(selected)} relative flex min-h-24 min-w-0 flex-col items-start justify-between gap-2 rounded-2xl border p-3 text-left text-sm leading-tight font-semibold wrap-break-word hover:bg-[#394831]`}>
                      <FilterTileArt group={quickKey} option={option} index={index} />
                      <span>{option === 'No training equipment' ? 'None' : option}</span>
                      {selected && <svg aria-hidden="true" viewBox="0 0 16 16" className="absolute top-2 right-2 size-4 text-lime" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m3 8 3 3 7-7" /></svg>}
                    </button>
                  )
                })}
              </div>
            </dialog>
            <ProgramFilterSheet dialog={filterDialog} draft={filterDraft}
              onChange={(key, value) => setFilterDraft((current) => ({ ...current, [key]: value }))}
              onClear={() => setFilterDraft(emptyFilters)}
              onApply={() => { setSelection(filterDraft); setShowAll(false); filterDialog.current?.close() }}
              onClose={() => filterButton.current?.focus({ preventScroll: true })} />
            {activeCount > 0 && <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
              <p className={`${muted} text-sm`}>{filters.map(({ key }) => selection[key]).filter(Boolean).join(' · ')}</p>
              <button type="button" className={`${focus} min-h-11 rounded-xl px-2 text-sm font-bold text-lime`} onClick={() => { resetFilters(); filterButton.current?.focus() }}>Clear filters</button>
            </div>}
            <ul id="explore-program-list" className="grid gap-2.5 not-empty:pt-[7mm]">
              {(showAll ? matches : matches.slice(0, 3)).map(({ program, index }) => (
                <li key={program.id}>
                  <button type="button" id={`explore-program-${index}`} onClick={(event) => open({ kind: 'program', index }, event.currentTarget)} className={`${panel} ${focus} grid min-h-[6.75rem] w-full scroll-mt-16 grid-cols-[minmax(0,29%)_minmax(0,1fr)_1.15rem] items-stretch gap-2.5 overflow-hidden pr-2.5 text-left hover:bg-[#303c26]`}>
                    <span aria-hidden="true" className={`relative isolate flex h-full min-w-0 flex-col justify-between overflow-hidden border-r border-[#dafda441] p-2.5 ${index % 3 === 1 ? 'bg-[linear-gradient(145deg,#dfeab4,#8b9e61)] text-[#19270f]' : 'bg-[linear-gradient(145deg,#506436,#28391d)] text-[#e5f8b9]'}`}>
                      <span className="relative z-10 text-sm leading-[1.05] font-extrabold tracking-tight">{program.id}</span>
                      <CategoryArt id={gearArt[program.gear] ?? 'bodyweight'} className="mt-1 size-9 self-end" />
                    </span>
                    <span className="grid content-center gap-1 py-2">
                      <span className="text-[.95rem] leading-snug font-extrabold tracking-tight">{program.name}</span>
                      <span className={`${muted} text-sm leading-snug`}>{program.gear} · {program.sessions.length} days/week</span>
                      <span className={`${muted} text-sm leading-snug`}>{program.levels.join(' / ')}</span>
                    </span>
                    <span className="self-center text-lime"><Arrow /></span>
                  </button>
                </li>
              ))}
            </ul>
            {!matches.length && <p className={`${panel} ${muted} p-4 text-sm`}>No programs match these filters. Try a different combination.</p>}
            {matches.length > 3 && <button type="button" aria-expanded={showAll} aria-controls="explore-program-list" onClick={() => setShowAll(!showAll)} className={`${panel} ${focus} mt-2.5 min-h-11 w-full px-3 text-sm font-bold text-lime hover:bg-[#303c26]`}>{showAll ? 'Show fewer programs' : `Show all ${matches.length} programs`}</button>}
          </section>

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
          <p className={`${muted} text-sm`}>{programSession && `${programSession.day} in the program · `}{exercises.length} exercises</p>
          <ol className="my-3 divide-y divide-[#f3efce33]">
            {exercises.map((exercise, index) => <li key={`${exercise.name}-${index}`} className="py-3"><span className="block text-base font-extrabold">{exercise.name}</span><span className={`${muted} text-sm`}>{exercise.prescription ?? `${exercise.sets} sets · ${exercise.reps} reps`}</span></li>)}
          </ol>
          <button type="button" disabled={!exercises.length} onClick={() => onAdd(routineName, exercises)} className={`${focus} min-h-12 w-full rounded-xl bg-[#c9eb7d] px-3 text-sm font-extrabold text-[#19220f] hover:bg-lime disabled:opacity-60`}>Add to {day} workout</button>
          <p className={`${muted} mt-3 text-sm`}>{programSession ? 'Targets and rest guidance carry into the planner as notes. Timed sets leave the rep field blank.' : 'Edit the sets and add your own weights in the planner.'}</p>
        </section>
      ) : program && section?.kind === 'program' ? (
        <section className="grid gap-3">
          <div className={`${panel} space-y-2 p-4 text-sm`}>
            <p className="font-extrabold">{program.levels.join(' / ')} · {program.goal}</p>
            <p className={muted}>{program.block} · {program.duration}</p>
            <p className={muted}><strong>Equipment:</strong> {program.equipment}</p>
          </div>
          <h2 className="text-base font-extrabold">Weekly schedule</h2>
          <ul className="grid gap-2">
            {weekdays.map((weekday) => {
              const session = program.sessions.find(({ day }) => day === weekday)
              return (
                <li key={weekday}>
                  {session ? (
                    <button type="button" id={`explore-routine-${weekday}`} onClick={() => setView({ kind: 'session', id: weekday, parent: section })} className={`${panel} ${focus} flex min-h-16 w-full items-center gap-3 p-3 text-left hover:bg-[#303c26]`}>
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#3a4c28] text-sm font-extrabold text-lime">{weekday}</span>
                      <span className="min-w-0 flex-1"><span className="block font-extrabold">{session.name}</span><span className={`${muted} text-sm`}>{session.moves.length} exercises</span></span>
                      <span className="text-lime"><Arrow /></span>
                    </button>
                  ) : (
                    <div className={`${panel} ${muted} flex min-h-11 items-center gap-3 px-3 py-2 text-sm`}><span className="w-11 text-center font-bold">{weekday}</span>Recovery</div>
                  )}
                </li>
              )
            })}
          </ul>
          <details className={`${panel} px-4 text-sm`}>
            <summary className={`${focus} min-h-11 cursor-pointer content-center font-extrabold`}>Program notes and progression</summary>
            <div className={`${muted} space-y-3 pb-4`}>
              <p>{program.notes}</p>
              <p>Warm up with 5–8 minutes of easy movement and lighter versions of the first lift. The listed strength sets are work sets.</p>
              {program.gear !== 'Boxing' && <ol className="space-y-2">{progression.map((week, index) => <li key={week}><strong>Week {index + 1}:</strong> {week}</li>)}</ol>}
              <p>Use only stable, suitable equipment. Don’t silently substitute movements when equipment is missing.</p>
            </div>
          </details>
        </section>
      ) : section?.kind === 'category' && (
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
