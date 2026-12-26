import Image from 'next/image'
import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { exerciseLibrary, type Exercise } from '@/lib/exercise-library'
import WorkoutHistory from './WorkoutHistory'
import ExploreRoutines from './ExploreRoutines'
import LotusAssistant, { LotusPromptLauncher } from './LotusAssistant'
import { SIGNED_OUT_EVENT } from './SignInPage'
import { logWorkout } from '@/app/(frontend)/workout-actions'

export type { Exercise }
type PlannedSet = { id: string; kg: string; reps: string }
type RoutineNote = { id: string; text: string }
type Lift = Exercise & {
  id: string
  rows: PlannedSet[]
  notes: RoutineNote[]
  repMode: 'reps' | 'range'
}
type DayPlan = { title: string; lifts: Lift[] }
const emptyPlan: DayPlan = { title: '', lifts: [] }
const newSet = (kg = '', reps = ''): PlannedSet => ({ id: crypto.randomUUID(), kg, reps })

function planLift(exercise: Exercise, fromTemplate = false): Lift {
  return {
    ...exercise,
    id: crypto.randomUUID(),
    rows: fromTemplate
      ? Array.from({ length: exercise.sets }, () => newSet(exercise.kg > 0 ? String(exercise.kg) : '', exercise.reps))
      : [newSet()],
    notes: fromTemplate && exercise.prescription ? [{ id: crypto.randomUUID(), text: exercise.prescription }] : [],
    repMode: fromTemplate && /[–-]/.test(exercise.reps) ? 'range' : 'reps',
  }
}
const library = exerciseLibrary
const exerciseFilters = [
  { key: 'equipment', label: 'Equipment', all: 'All Equipment' },
  { key: 'muscle', label: 'Muscle Group', all: 'All Muscles' },
] as const
type FilterKey = typeof exerciseFilters[number]['key']
type Filters = Record<FilterKey, string>
type FilterOption = { value: string; label: string; art?: number | string }
const emptyFilters: Filters = { equipment: '', muscle: '' }
const primaryEquipment: FilterOption[] = [
  { value: 'Bodyweight', label: 'None', art: 0 },
  { value: 'Barbell', label: 'Barbell', art: 1 },
  { value: 'Dumbbell', label: 'Dumbbell', art: 2 },
  { value: 'Kettlebell', label: 'Kettlebell', art: 3 },
  { value: 'Machine', label: 'Machine', art: 4 },
  { value: 'Weight Plate', label: 'Plate', art: 5 },
  { value: 'Resistance Band', label: 'Resistance Band', art: 6 },
  { value: 'Suspension', label: 'Suspension Band', art: 7 },
  { value: 'Other Equipment', label: 'Other', art: 8 },
]
const extraEquipmentArt: Record<string, string> = {
  'Ab Wheel': 'ab-wheel', 'Added Weight': 'triceps-dip-weighted', Bench: 'step-up',
  Cable: 'triceps-pushdown', 'Gymnastic Rings': 'ring-dips', 'Medicine Ball': 'wall-ball',
  'Plyo Box': 'box-jump', 'Pull-up Bar': 'wide-pull-up', Rope: 'jump-rope',
  Sandbag: 'walking-lunge-sandbag', Sled: 'sled-push', 'Smith Machine': 'squat-smith-machine',
  'Trap Bar': 'deadlift-trap-bar',
}
const bodyOptions = (entries: [string, string | number][]): FilterOption[] =>
  entries.map(([value, art]) => ({ value, label: value, art }))
const filterGroups: Record<FilterKey, { title?: string; options: FilterOption[] }[]> = {
  equipment: [
    { options: primaryEquipment },
    { title: 'More Equipment', options: [...new Set(library.map((item) => item.equipment))].sort()
      .filter((value) => !primaryEquipment.some((option) => option.value === value))
      .map((value) => ({ value, label: value, art: extraEquipmentArt[value] })) },
  ],
  muscle: [
    { title: 'Upper Body', options: bodyOptions([
      ['Abdominals', 9], ['Biceps', 10], ['Chest', 11], ['Forearms', 12], ['Lats', 13],
      ['Lower Back', 14], ['Neck', 15], ['Shoulders', 16], ['Traps', 17], ['Triceps', 18], ['Upper Back', 19],
    ]) },
    { title: 'Lower Body', options: bodyOptions([
      ['Abductors', 'hip-abduction-machine'], ['Adductors', 'hip-adduction-machine'],
      ['Calves', 'standing-calf-raise'], ['Glutes', 'glute-bridge'],
      ['Hamstrings', 'lying-leg-curl-machine'], ['Quadriceps', 'leg-extension-machine'],
    ]) },
    { title: 'Other', options: bodyOptions([['Cardio', 'running'], ['Full Body', 'jumping-jack'], ['Other', 'stretching']]) },
  ],
}
const popularExercises = new Set(library.slice(0, 20))
const exerciseFocus = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current'
const filterAccent = 'border-[#def99a] bg-[#c9eb7d] text-[#19220f]'
const exerciseMuted = 'text-[#e4e5d1]'
type RoutineMode = 'library' | 'routines' | 'lotus'
const glass = 'rounded-2xl border border-[#f3efce39] bg-[#dcdba626] shadow-[inset_0_1px_0_#fff1]'
const pale = 'min-h-11 rounded-2xl border border-[#def99a] bg-[#c9eb7d] px-3 font-extrabold text-[#19220f] hover:bg-[#def6a4] disabled:cursor-not-allowed disabled:bg-[#a6b876]'
const field = 'min-h-11 w-full rounded-xl border border-[#f3efce39] bg-[#222919] px-3 text-sm text-[#f4f1df]'
const weekday = new Intl.DateTimeFormat('en', { weekday: 'long' })

function keyFor(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function shift(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function useWorkoutPlanner() {
  const [date, setDate] = useState(() => new Date())
  const [plans, setPlans] = useState<Record<string, DayPlan>>({})
  function save(plan: DayPlan) {
    setPlans((current) => ({ ...current, [keyFor(date)]: plan }))
  }
  function saveForKey(dayKey: string, plan: DayPlan) {
    setPlans((current) => ({ ...current, [dayKey]: plan }))
  }
  return { date, setDate, plans, save, saveForKey }
}

// Lotus props for surfaces outside the planner (the Home chat). Saves go straight to the week's plans.
export function lotusPropsFor({ date, plans, saveForKey }: ReturnType<typeof useWorkoutPlanner>) {
  const monday = shift(date, -((date.getDay() + 6) % 7))
  const currentDayKey = keyFor(date)
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const day = shift(monday, i)
    return { key: keyFor(day), label: weekday.format(day) }
  })
  const weekPlans = weekDays.map(({ key, label }) => {
    const plan = plans[key] ?? emptyPlan
    return {
      dayKey: key,
      dayLabel: label,
      title: plan.title,
      exercises: plan.lifts.map((lift) => ({
        name: lift.name,
        muscle: lift.muscle,
        sets: lift.rows.length,
        reps: lift.rows[0]?.reps || lift.reps,
        kg: Number(lift.rows[0]?.kg) || lift.kg,
      })),
    }
  })
  return {
    catalog: library,
    currentDayKey,
    currentDayLabel: weekday.format(date),
    weekDays,
    weekPlans,
    onSaveWorkout: (dayKey: string, routineTitle: string, exercises: Exercise[], mergeMode: 'merge' | 'replace') => {
      const base = plans[dayKey] ?? emptyPlan
      const added = exercises.map((exercise) => planLift(exercise, true))
      saveForKey(dayKey, {
        title: mergeMode === 'replace' || !base.title.trim() ? routineTitle : base.title,
        lifts: mergeMode === 'replace' ? added : [...base.lifts, ...added],
      })
    },
    onRemoveExercise: (dayKey: string, exerciseName: string) => {
      const base = plans[dayKey] ?? emptyPlan
      saveForKey(dayKey, { ...base, lifts: base.lifts.filter((lift) => lift.name !== exerciseName) })
    },
  }
}

type IconName = 'plus' | 'dots' | 'lift' | 'search' | 'info' | 'check' | 'close' | 'history' | 'note' | 'chevron' | 'options'
const icons: Record<IconName, string> = {
  plus: 'M12 5v14M5 12h14',
  dots: 'M5 12h.02m6.98 0h.02m6.98 0h.02',
  lift: 'M2 10v4m4-7v10m12-10v10m4-7v4M6 12h12',
  search: 'M21 21l-5-5m2-5a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v5m0-8h.01',
  check: 'm5 12 4 4L19 6',
  close: 'm6 6 12 12M18 6 6 18',
  history: 'M3 11a9 9 0 1 1 2.6 7M3 4v7h7m2-4v5l3 2',
  note: 'M11 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v3m-5-8v5h5m0 6v8m-4-4h8',
  chevron: 'm6 9 6 6 6-6',
  options: 'M12 5h.01M12 12h.01M12 19h.01',
}

function Icon({ name, size = 21 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'dots' || name === 'options' ? 3.2 : 1.8} strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>
}

const catalogFiles = new Set(process.env.NEXT_PUBLIC_EXERCISE_FILES?.split(','))
const legacyReference: Record<string, string> = {
  'bench-press-barbell': 'barbell-bench', 'deadlift-barbell': 'barbell-deadlift',
  'bent-over-row-barbell': 'barbell-row', 'cable-fly-crossovers': 'cable-fly',
  'bench-press-dumbbell': 'dumbbell-bench', 'bicep-curl-dumbbell': 'dumbbell-curl',
  'face-pull': 'face-pull',
}

function Thumbnail({ image, referenceImage, round = false }: { image: string; referenceImage?: string; round?: boolean }) {
  const [attempt, setAttempt] = useState(0)
  const style = round ? 'size-[calc(3rem+1mm)] shrink-0 rounded-full border border-[#f3efce39] object-cover' : 'aspect-[1.65] w-[min(26cqw,8rem)] shrink-0 rounded-xl object-cover'
  const legacy = referenceImage && legacyReference[referenceImage.replace('exercise-catalog/', '').replace('.webp', '')]
  const available = referenceImage && catalogFiles.has(referenceImage.replace('exercise-catalog/', ''))
  const source = [available && referenceImage, legacy && `exercise-reference/${legacy}.png`, image && `${image}.webp`].filter(Boolean)[attempt]
  return source
    ? <Image unoptimized key={source} width={216} height={216} className={style} src={`/fitness/${source}`} alt="" loading={round ? 'lazy' : undefined} decoding="async" onError={() => setAttempt((value) => value + 1)} />
    : <div className={`${style} grid place-items-center bg-[#232b19] text-[#cee982]`}><Icon name="lift" /></div>
}

function FilterArt({ art }: { art?: FilterOption['art'] }) {
  const [failed, setFailed] = useState(false)
  const sprite = typeof art === 'number'
  const image = sprite ? 'exercise-filter-art.webp' : `exercise-catalog/${art}.webp`
  return (
    <span aria-hidden="true" className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-[#f4f1df] text-[#344324] min-[370px]:size-11">
      {art === undefined || failed || (!sprite && !catalogFiles.has(`${art}.webp`)) ? <Icon name="dots" size={18} /> : (
        <Image unoptimized width={sprite ? 440 : 216} height={sprite ? 352 : 216} alt="" decoding="async" src={`/fitness/${image}`} onError={() => setFailed(true)}
          className={sprite ? 'absolute max-w-none' : 'size-full object-cover'}
          style={sprite ? { width: '500%', left: `${-(art % 5) * 100}%`, top: `${-Math.floor(art / 5) * 100}%` } : undefined} />
      )}
    </span>
  )
}

function ExerciseFilterSheet({ kind, draft, onDraft, onApply, onDismiss, count }: {
  kind: FilterKey
  draft: Filters
  onDraft: (filters: Filters) => void
  onApply: () => void
  onDismiss: () => void
  count: number
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    const sheet = dialog.current
    sheet?.showModal()
    title.current?.focus()
    return () => { if (sheet?.open) sheet.close() }
  }, [])

  return (
    <dialog ref={dialog} aria-labelledby="exercise-filter-title"
      onCancel={(event) => { event.preventDefault(); onDismiss() }}
      onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect()
        if (event.target === event.currentTarget && (event.clientY < bounds.top || event.clientY >= bounds.bottom || event.clientX < bounds.left || event.clientX >= bounds.right)) onDismiss()
      }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto w-full max-w-none overflow-hidden rounded-t-[1.8rem] border border-[#e6ecc035] bg-[#20281b] bg-[radial-gradient(ellipse_at_top_right,#45582d,transparent_64%)] p-0 text-[#f4f1df] backdrop:bg-[#10160f]/65 open:flex open:h-[83dvh] open:max-h-none open:flex-col max-sm:px-[max(env(safe-area-inset-left),env(safe-area-inset-right))] sm:inset-y-0 sm:my-auto sm:max-w-[min(92vw,44rem)] sm:rounded-[1.8rem] sm:open:h-[min(48rem,94dvh)]">
      <header className="relative shrink-0 border-b border-[#f3efce39] px-14 pt-[1.65rem] pb-3.5 text-center">
        <span aria-hidden="true" className="absolute top-1.5 left-1/2 h-1 w-12 -translate-x-1/2 rounded-full bg-[#a6b876]" />
        <h2 id="exercise-filter-title" ref={title} tabIndex={-1} className="text-base font-semibold outline-none">{exerciseFilters.find((filter) => filter.key === kind)?.label}</h2>
        <button type="button" aria-label="Close filters" onClick={onDismiss} className={`${exerciseFocus} absolute right-2 bottom-1 grid size-11 place-items-center rounded-full text-[#d9f69a] hover:bg-[#dcdba626]`}><Icon name="close" size={17} /></button>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-3.5 py-4 min-[370px]:px-4">
        {filterGroups[kind].map(({ title: label, options }) => (
          <section key={label ?? kind} aria-label={label ?? 'Equipment options'}>
            {label && <h3 className={`${exerciseMuted} mb-3.5 text-[15px] font-medium`}>{label}</h3>}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3 sm:grid-cols-3 min-[370px]:gap-3.5">
              {options.map(({ value, label, art }) => {
                const active = draft[kind] === value
                return <button key={value} type="button" aria-pressed={active}
                  onClick={() => onDraft({ ...draft, [kind]: active ? '' : value })}
                  className={`${exerciseFocus} flex min-h-[3.85rem] min-w-0 items-center gap-2 rounded-xl border-2 px-1.5 py-2 text-left text-sm leading-tight min-[370px]:px-2 ${active ? 'border-[#c9eb7d] bg-[#465833] text-[#f6ffe8]' : 'border-[#f3efce39] bg-[#dcdba626] hover:bg-[#dcdba640]'}`}>
                  <FilterArt art={art} /><span className="min-w-0 wrap-break-word">{label}</span>
                </button>
              })}
            </div>
          </section>
        ))}
      </div>
      <footer className="grid shrink-0 grid-cols-2 gap-3 border-t border-[#f3efce39] bg-[#26301d] px-3.5 pt-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] min-[370px]:gap-3.5 min-[370px]:px-4">
        <button type="button" onClick={() => onDraft(emptyFilters)} className={`${exerciseFocus} ${glass} min-h-11 px-2 text-sm font-semibold hover:bg-[#dcdba640]`}>Clear Filters</button>
        <button type="button" onClick={onApply} className={`${exerciseFocus} ${pale} text-sm`}>
          <span aria-live="polite">Show {count} {count === 1 ? 'result' : 'results'}</span>
        </button>
      </footer>
    </dialog>
  )
}

function ExercisePicker({ heading, onCancel, onCreate }: {
  heading: RefObject<HTMLHeadingElement | null>
  onCancel: () => void
  onCreate: (exercises: Exercise[]) => void
}) {
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<Filters>(emptyFilters)
  const [draft, setDraft] = useState<Filters>(emptyFilters)
  const [sheet, setSheet] = useState<FilterKey | null>(null)
  const [selected, setSelected] = useState<Exercise[]>([])
  const [details, setDetails] = useState<string | null>(null)
  const results = useRef<HTMLDivElement>(null)
  const triggers = useRef<Partial<Record<FilterKey, HTMLButtonElement | null>>>({})
  const restore = useRef<FilterKey | null>(null)
  const term = query.trim()
  const matching = library.filter((item) => item.name.toLowerCase().includes(term.toLowerCase()))
  const filterMatches = (values: Filters) => matching.filter((item) => exerciseFilters.every(({ key }) => !values[key] || item[key] === values[key]))
  const shown = filterMatches(filters)
  const popular = term ? [] : shown.filter((item) => popularExercises.has(item))
  const other = term ? shown : shown.filter((item) => !popularExercises.has(item))

  useLayoutEffect(() => {
    if (!sheet && restore.current) {
      triggers.current[restore.current]?.focus({ preventScroll: true })
      restore.current = null
    }
  }, [sheet, filters])

  function closeSheet() {
    restore.current = sheet
    setSheet(null)
  }

  function toggle(item: Exercise) {
    setSelected((current) => current.some((choice) => choice.name === item.name)
      ? current.filter((choice) => choice.name !== item.name)
      : [...current, item])
  }

  const renderResults = (title: string, items: Exercise[]) => (
    <section aria-label={title}>
      <h2 className="px-4 pt-5 pb-2 text-lg font-semibold tracking-tight">{title}</h2>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [&>li]:border-b [&>li]:border-[#f3efce30]">
        {items.map((item) => {
          const picked = selected.some((choice) => choice.name === item.name)
          const expanded = details === item.name
          return <li key={item.name}>
            <div className={`flex items-center gap-1 px-4 ${picked ? 'bg-[#c9eb7d29]' : ''}`}>
              <button type="button" aria-pressed={picked} onClick={() => toggle(item)} className={`${exerciseFocus} flex min-h-[4.75rem] min-w-0 flex-1 items-center gap-3 rounded-lg py-2 text-left hover:bg-[#dcdba626]`}>
                <Thumbnail image={item.image} referenceImage={item.referenceImage} round />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium leading-snug wrap-break-word">{item.name}</span>
                  <span className={`${exerciseMuted} mt-1 block text-sm`}>{item.muscle}</span>
                </span>
                {picked && <span className="shrink-0 text-[#d9f69a]"><Icon name="check" size={18} /></span>}
              </button>
              <button type="button" aria-label={`Details for ${item.name}`} aria-expanded={expanded} onClick={() => setDetails(expanded ? null : item.name)} className={`${exerciseFocus} -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-[#d9f69a] hover:bg-[#dcdba626]`}><Icon name="info" size={18} /></button>
            </div>
            {expanded && <p className={`${exerciseMuted} pb-3 pl-20 pr-4 text-sm`}>Equipment: {item.equipment} · {item.sets} sets × {item.reps} reps</p>}
          </li>
        })}
      </ul>
    </section>
  )

  return <>
    <header className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <button type="button" onClick={onCancel} className={`${exerciseFocus} ${glass} min-h-11 justify-self-start rounded-full! px-3 text-sm font-bold hover:bg-[#dcdba640]`}>Cancel</button>
      <h1 ref={heading} tabIndex={-1} className="text-center text-lg leading-tight font-extrabold">Add Exercise</h1>
      <button type="button" disabled={!selected.length} onClick={() => onCreate(selected)} className={`${exerciseFocus} ${pale} justify-self-end rounded-full! text-sm`}>Create</button>
    </header>
    <div className="mt-3 grid shrink-0 grid-cols-1 gap-3 px-4 pb-1 md:grid-cols-2 md:items-center">
      <label className="relative block">
        <span className="sr-only">Search exercise</span>
        <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-[#d9f69a]"><Icon name="search" size={20} /></span>
        <input type="search" value={query} onChange={(event) => { setQuery(event.currentTarget.value); results.current?.scrollTo(0, 0) }} className={`${exerciseFocus} ${field} pl-10 placeholder:text-[#d7d9c6]`} placeholder="Search exercise" maxLength={80} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        {exerciseFilters.map(({ key, label, all }) => {
          const value = filters[key]
          const name = filterGroups[key].flatMap((group) => group.options).find((option) => option.value === value)?.label ?? value
          return <div key={key} className={`flex min-w-0 items-center rounded-xl border ${value ? filterAccent : 'border-[#f3efce39] bg-[#222919]'}`}>
            <button type="button" ref={(button) => { triggers.current[key] = button }} aria-haspopup="dialog" aria-expanded={sheet === key} aria-label={value ? `${label}: ${name}` : all}
              onClick={() => { setDraft(filters); setSheet(key) }}
              className={`${exerciseFocus} min-h-11 min-w-0 flex-1 rounded-xl px-2 text-sm font-semibold wrap-break-word ${value ? 'pl-3 text-left' : 'hover:bg-[#dcdba626]'}`}>{value ? name : all}</button>
            {value && <button type="button" aria-label={`Clear ${label.toLowerCase()} filter`} onClick={() => {
              restore.current = key
              setFilters({ ...filters, [key]: '' })
              results.current?.scrollTo(0, 0)
            }} className={`${exerciseFocus} grid size-11 shrink-0 place-items-center rounded-xl`}><span className="grid size-5 place-items-center rounded-full bg-[#e6f7be]"><Icon name="close" size={13} /></span></button>}
          </div>
        })}
      </div>
      <p role="status" className={selected.length ? `${exerciseMuted} text-right text-sm md:col-span-full` : 'sr-only'}>
        {shown.length} {shown.length === 1 ? 'exercise' : 'exercises'}{selected.length ? ` · ${selected.length} selected` : ''}
      </p>
    </div>
    <div ref={results} className="min-h-32 flex-1 overflow-y-auto overscroll-y-auto pb-[max(1rem,env(safe-area-inset-bottom))]">
      {popular.length > 0 && renderResults('Popular Exercises', popular)}
      {other.length > 0 && renderResults(term ? 'Search Results' : 'All Exercises', other)}
      {!shown.length && <section className="px-4 pt-5"><h2 className="text-lg font-semibold">No matching exercises</h2><p className={`${exerciseMuted} mt-2 text-sm`}>Try a different search or clear a filter to see more exercises.</p></section>}
      {term && !matching.some((item) => item.name.toLowerCase() === term.toLowerCase()) && (
        <button type="button" aria-pressed={selected.some((item) => item.name === term)} className={`${exerciseFocus} ${glass} mx-4 mt-3 min-h-11 w-[calc(100%-2rem)] px-3 py-2 text-left text-sm font-semibold wrap-break-word hover:bg-[#dcdba640]`} onClick={() => toggle({ name: term, image: '', sets: 3, reps: '10', kg: 0, equipment: 'Custom', muscle: 'Custom' })}>
          {selected.some((item) => item.name === term) ? 'Remove custom exercise:' : 'Select custom exercise:'} {term}
        </button>
      )}
    </div>
    {sheet && <ExerciseFilterSheet kind={sheet} draft={draft} onDraft={setDraft} count={filterMatches(draft).length} onDismiss={closeSheet} onApply={() => {
      setFilters(draft)
      setDetails(null)
      results.current?.scrollTo(0, 0)
      closeSheet()
    }} />}
  </>
}

const setGrid = 'grid grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2.5'

function RoutineExercise({ item, onChange, onRemove, onHistory }: {
  item: Lift
  onChange: (patch: Partial<Lift>) => void
  onRemove: () => void
  onHistory: () => void
}) {
  const id = useId()
  const [optionsOpen, setOptionsOpen] = useState(false)
  const addNoteButton = useRef<HTMLButtonElement>(null)
  const newNoteInput = useRef<HTMLTextAreaElement>(null)
  const newNoteId = useRef<string | null>(null)
  const optionsButton = useRef<HTMLButtonElement>(null)
  const newRow = useRef<string | null>(null)
  const newRowInput = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (newNoteId.current) {
      newNoteInput.current?.focus()
      newNoteId.current = null
    }
  }, [item.notes.length])
  useLayoutEffect(() => {
    if (newRow.current) {
      newRowInput.current?.focus()
      newRow.current = null
    }
  }, [item.rows.length])

  function editSet(rowId: string, patch: Partial<PlannedSet>) {
    onChange({ rows: item.rows.map((row) => row.id === rowId ? { ...row, ...patch } : row) })
  }

  return (
    <article aria-labelledby={`${id}-name`} className="min-w-0 border-t border-[#f3efce39] pt-4">
      <div className="flex items-center gap-3">
        <Thumbnail image={item.image} referenceImage={item.referenceImage} round />
        <h2 id={`${id}-name`} className="min-w-0 flex-1 text-base leading-snug font-extrabold wrap-break-word text-[#e2f9a8]">{item.name}</h2>
        <button type="button" ref={optionsButton} aria-label={`Options for ${item.name}`} aria-expanded={optionsOpen} aria-controls={optionsOpen ? `${id}-options` : undefined}
          onClick={() => setOptionsOpen(!optionsOpen)} className={`${exerciseFocus} grid size-11 shrink-0 place-items-center rounded-xl hover:bg-[#dcdba626]`}>
          <Icon name="options" />
        </button>
      </div>
      {optionsOpen && <div id={`${id}-options`} className={`${glass} mt-2 flex flex-wrap justify-end gap-1 p-1`}>
        {item.rows.length > 1 && <button type="button" className="min-h-11 rounded-xl px-3 text-sm font-semibold hover:bg-white/10" onClick={() => {
          onChange({ rows: item.rows.slice(0, -1) })
          setOptionsOpen(false)
          optionsButton.current?.focus()
        }}>Remove last set</button>}
        <button type="button" className="min-h-11 rounded-xl px-3 text-sm font-semibold text-[#ffe2cb] hover:bg-white/10" onClick={onRemove}>Remove exercise</button>
      </div>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={onHistory} aria-label={`History for ${item.name}`} className={`${exerciseFocus} ${glass} inline-flex min-h-11 items-center gap-2 rounded-xl! px-3 text-sm font-semibold hover:bg-[#dcdba640]`}>
          <Icon name="history" size={18} /> History
        </button>
        <button type="button" ref={addNoteButton} aria-label={`Add note for ${item.name}`} onClick={() => {
          const note = { id: crypto.randomUUID(), text: '' }
          newNoteId.current = note.id
          onChange({ notes: [...item.notes, note] })
        }} className={`${exerciseFocus} ${glass} inline-flex min-h-11 items-center gap-2 rounded-xl! px-3 text-sm font-semibold hover:bg-[#dcdba640]`}>
          <Icon name="note" size={18} /> Note
        </button>
      </div>
      {item.notes.length > 0 && <ul aria-label={`Pinned notes for ${item.name}`} className="mt-3 space-y-2">
        {item.notes.map((note, index) => (
          <li key={note.id} className="flex min-w-0 items-start gap-1 rounded-xl bg-[#222919] pl-2.5">
            <span aria-hidden="true" className="mt-3 shrink-0 text-[#d9f69a]"><Icon name="note" size={17} /></span>
            <textarea ref={newNoteId.current === note.id ? newNoteInput : undefined}
              aria-label={`Note ${index + 1} for ${item.name}`} value={note.text} onChange={(event) => {
                const text = event.currentTarget.value
                onChange({ notes: item.notes.map((entry) => entry.id === note.id ? { ...entry, text } : entry) })
              }} placeholder="Add a note pinned to the routine" maxLength={500} rows={1}
              className={`${exerciseFocus} min-h-11 min-w-0 flex-1 resize-none rounded-lg px-2 py-2.5 text-sm [field-sizing:content] placeholder:text-[#d7d9c6]`} />
            <button type="button" aria-label={`Remove note ${index + 1} for ${item.name}`} onClick={() => {
              onChange({ notes: item.notes.filter((entry) => entry.id !== note.id) })
              addNoteButton.current?.focus()
            }} className={`${exerciseFocus} grid size-11 shrink-0 place-items-center rounded-xl hover:bg-white/10`}><Icon name="close" size={16} /></button>
          </li>
        ))}
      </ul>}
      <div className={`${setGrid} ${exerciseMuted} mt-2 text-center text-sm font-semibold tracking-wide`}>
        <span>SET</span><span>KG</span>
        <label className="relative min-w-0">
          <span className="sr-only">{`Rep format for ${item.name}`}</span>
          <select value={item.repMode} onChange={(event) => {
            const repMode = event.currentTarget.value === 'range' ? 'range' : 'reps'
            onChange(repMode === 'range' ? { repMode } : {
              repMode, rows: item.rows.map((row) => ({ ...row, reps: row.reps.split(/[–-]/)[0].trim() })),
            })
          }} className={`${exerciseFocus} min-h-11 w-full appearance-none rounded-lg pr-4 pl-1 text-center [color-scheme:dark]`}>
            <option value="reps" className="bg-[#222919]">REPS</option>
            <option value="range" className="bg-[#222919]">REP RANGE</option>
          </select>
          <span className="pointer-events-none absolute inset-y-0 right-2 grid place-items-center"><Icon name="chevron" size={14} /></span>
        </label>
      </div>
      <div className="space-y-2">
        {item.rows.map((row, index) => (
          <div key={row.id} className={setGrid}>
            <span className={`${glass} grid min-h-11 place-items-center rounded-xl! text-sm font-bold`}>{index + 1}</span>
            <input ref={newRow.current === row.id ? newRowInput : undefined} aria-label={`${item.name}, set ${index + 1}, weight in kilograms`}
              type="number" min="0" max="999" step="any" inputMode="decimal" value={row.kg} onChange={(event) => editSet(row.id, { kg: event.currentTarget.value })}
              placeholder="–" className={`${field} ${exerciseFocus} min-w-0 px-2 text-center placeholder:text-[#d7d9c6]`} />
            <input aria-label={`${item.name}, set ${index + 1}, ${item.repMode === 'range' ? 'rep range' : 'reps'}`}
              title={item.repMode === 'range' ? 'Enter a rep count or a range such as 8–12.' : 'Enter a whole number of reps.'}
              inputMode={item.repMode === 'range' ? 'text' : 'numeric'} pattern={item.repMode === 'range' ? '[0-9]{1,3}( ?[\\-–] ?[0-9]{1,3})?' : '[0-9]{1,3}'}
              maxLength={9} value={row.reps} onChange={(event) => editSet(row.id, { reps: event.currentTarget.value })} placeholder={item.repMode === 'range' ? '8–12' : '–'}
              className={`${field} ${exerciseFocus} min-w-0 px-2 text-center placeholder:text-[#d7d9c6]`} />
          </div>
        ))}
      </div>
      <button type="button" onClick={() => {
        const row = newSet()
        newRow.current = row.id
        onChange({ rows: [...item.rows, row] })
      }} className={`${exerciseFocus} ${glass} mt-4 flex min-h-11 w-full items-center justify-center gap-2 text-sm font-bold hover:bg-[#dcdba640]`}>
        <Icon name="plus" size={18} /> Add Set
      </button>
    </article>
  )
}

export default function WorkoutPlanner({ heading, planner, logoRef, logoInFlight, onInterruptFlight }: {
  heading: RefObject<HTMLHeadingElement | null>
  planner: ReturnType<typeof useWorkoutPlanner>
  logoRef: RefObject<HTMLImageElement | null>
  logoInFlight: boolean
  onInterruptFlight: () => void
}) {
  const { date, setDate, plans, save, saveForKey } = planner
  const [mode, setMode] = useState<'week' | 'day' | 'history' | RoutineMode>('week')
  const [draftPlan, setDraftPlan] = useState<DayPlan>(emptyPlan)
  const { title, lifts } = draftPlan
  const [logoFailed, setLogoFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const [historyExercise, setHistoryExercise] = useState<string | null>(null)
  const [historyFrom, setHistoryFrom] = useState<'week' | 'day'>('week')
  const [logPending, setLogPending] = useState(false)
  const [logError, setLogError] = useState('')
  const view = useRef<HTMLElement>(null)
  const routineButtons = useRef<Partial<Record<RoutineMode, HTMLButtonElement | null>>>({})
  const weekButtons = useRef<Record<string, HTMLButtonElement | null>>({})
  const returnFocus = useRef<'day' | RoutineMode | null>(null)
  const monday = shift(date, -((date.getDay() + 6) % 7))
  const savedPlan = plans[keyFor(date)]
  const editingSavedPlan = Boolean(savedPlan?.title || savedPlan?.lifts.length)

  function updateLifts(update: (items: Lift[]) => Lift[]) {
    setDraftPlan((current) => ({ ...current, lifts: update(current.lifts) }))
  }

  useEffect(() => {
    if (mode !== 'week') view.current?.parentElement?.scrollTo({ top: 0 })
    if (mode === 'day') {
      if (returnFocus.current === 'library' || returnFocus.current === 'routines') routineButtons.current[returnFocus.current]?.focus({ preventScroll: true })
      else heading.current?.focus({ preventScroll: true })
    }
    if (mode === 'routines' || mode === 'library' || mode === 'history' || mode === 'lotus') heading.current?.focus({ preventScroll: true })
    if (mode === 'week' && returnFocus.current === 'day') weekButtons.current[keyFor(date)]?.focus()
    returnFocus.current = null
  }, [mode, date, heading])

  function openRoutineView(next: RoutineMode) {
    setNotice('')
    setMode(next)
  }

  function backToDay(from: RoutineMode) {
    returnFocus.current = from
    setMode('day')
  }

  function openDay(day: Date) {
    if (logoInFlight) onInterruptFlight()
    setDate(day)
    setDraftPlan(plans[keyFor(day)] ?? emptyPlan)
    setLogError('')
    setNotice('')
    setMode('day')
  }

  function finishDay(keepChanges: boolean) {
    if (keepChanges) save({ title: title.trim(), lifts })
    returnFocus.current = 'day'
    setDraftPlan(emptyPlan)
    setNotice(keepChanges ? `${weekday.format(date)} workout saved for this visit.` : '')
    setMode('week')
  }

  function openHistory(from: 'week' | 'day', exercise: string | null = null) {
    setNotice('')
    setHistoryFrom(from)
    setHistoryExercise(exercise)
    setMode('history')
  }

  async function recordWorkout() {
    if (logPending) return
    const entries = lifts.map((item) => ({
      name: item.name, note: item.notes.map(({ text }) => text.trim()).filter(Boolean).join('\n\n'),
      sets: item.rows.filter(({ kg, reps }) => kg !== '' || reps.trim()).map(({ kg, reps }) => ({ kg: kg === '' ? null : Number(kg), reps: reps.trim() })),
    })).filter(({ sets }) => sets.length)
    if (!entries.length) {
      setLogError('Enter reps for at least one completed set to log a workout.')
      return
    }
    const longNotes = entries.find(({ note }) => note.length > 500)
    if (longNotes) {
      setLogError(`Shorten the notes for ${longNotes.name} to 500 characters total before logging.`)
      return
    }
    setLogError('')
    setLogPending(true)
    try {
      const result = await logWorkout({ date: keyFor(date), title: title.trim() || `${weekday.format(date)} workout`, exercises: entries })
      if ('error' in result) {
        if (result.signIn) {
          // Keep the routine, then return to the start page to sign in again.
          save({ title: title.trim(), lifts })
          window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
        } else setLogError(result.error)
      } else {
        save({ title: title.trim(), lifts })
        openHistory('day')
        setNotice('Workout logged.')
      }
    } catch {
      setLogError('Could not reach the server. Your routine is still open.')
    } finally {
      setLogPending(false)
    }
  }

  const currentDayKey = keyFor(date)
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = shift(monday, i)
    return { key: keyFor(d), label: weekday.format(d) }
  })
  const weekPlans = weekDays.map(({ key, label }) => {
    const plan = key === currentDayKey ? draftPlan : (plans[key] ?? emptyPlan)
    return {
      dayKey: key,
      dayLabel: label,
      title: plan.title,
      exercises: plan.lifts.map((lift) => ({
        name: lift.name,
        muscle: lift.muscle,
        sets: lift.rows.length,
        reps: lift.rows[0]?.reps || lift.reps,
        kg: Number(lift.rows[0]?.kg) || lift.kg,
      })),
    }
  })

  return (
    <main ref={view} key={mode} data-exercise-picker={mode === 'library' || mode === 'lotus' ? '' : undefined} className={mode === 'library' || mode === 'lotus'
      ? `absolute inset-0 z-20 mx-auto flex min-w-0 flex-col overflow-y-auto overscroll-contain text-[#f4f1df] [color-scheme:dark] ${mode === 'lotus' ? 'bg-[linear-gradient(180deg,#161e13f0,#0d120bf8)] backdrop-blur-md' : 'bg-[#10160f]/35'}`
      : `mx-auto max-w-6xl pb-4 ${mode === 'week' ? '' : 'px-[min(1.3cqw,1rem)] pt-[min(5cqw,2rem)] motion-safe:animate-[dashboard-rise_480ms_ease-out_backwards]'}`}>
      {mode !== 'library' && mode !== 'routines' && mode !== 'lotus' && <header className={mode === 'week' ? 'flex items-center justify-between gap-3 px-1.5 pt-3 pb-4' : mode === 'day' ? 'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2' : 'flex items-center justify-between gap-2'}>
        {mode === 'day' && <button type="button" className={`${glass} min-h-11 justify-self-start rounded-full! px-3 text-sm font-bold hover:bg-[#dcdba640]`} onClick={() => finishDay(false)}>Cancel</button>}
        <h1 ref={heading} tabIndex={-1} className={`leading-tight font-extrabold tracking-tight ${mode === 'week' ? `ml-2 text-left text-xl ${logoInFlight ? 'invisible' : 'motion-safe:animate-[dashboard-rise_700ms_cubic-bezier(.22,.75,.23,1)_backwards]'}` : mode === 'day' ? 'text-center text-[clamp(1rem,5cqw,1.25rem)]' : 'text-[clamp(1.35rem,6.2cqw,1.75rem)]'}`}>{mode === 'history' ? (historyExercise ? 'Exercise History' : 'Workout History') : mode === 'day' ? (editingSavedPlan ? 'Edit Routine' : 'Create Routine') : 'Workout'}</h1>
        {mode === 'day' && <button type="submit" form="day-routine" className={`${pale} min-w-16 justify-self-end rounded-full! text-sm`} disabled={!editingSavedPlan && !title.trim() && !lifts.length}>Save</button>}
        {mode === 'week' && <div className="grid size-[clamp(44px,14cqw,55px)] shrink-0 place-items-center">
          <Image unoptimized
            width={300} height={200}
            ref={logoRef}
            src={`/${logoFailed ? 'fitness/planner-lotus.webp' : 'intro/lotus.webp'}`}
            alt=""
            className={`lotus-glow pointer-events-none aspect-3/2 w-full object-contain ${logoInFlight ? 'invisible' : ''}`}
            onError={() => setLogoFailed(true)}
          />
        </div>}
      </header>}
      {mode === 'week' && <>
        <button type="button" onClick={() => { if (logoInFlight) onInterruptFlight(); openHistory('week') }} className={`${glass} mx-[1.3cqw] mb-1 flex min-h-11 items-center gap-2 px-4 text-sm font-bold hover:bg-[#dcdba640] ${logoInFlight ? 'invisible' : 'motion-safe:animate-[dashboard-rise_700ms_cubic-bezier(.22,.75,.23,1)_backwards]'}`}><Icon name="history" size={18} /> Workout History</button>
        <div role="group" aria-label="Workout week" inert={logoInFlight} className={`mx-[min(1.3cqw,1rem)] mt-3 grid grid-cols-1 gap-2 min-[34rem]:grid-cols-2 md:gap-4 lg:grid-cols-3 wide:grid-cols-4 ${logoInFlight ? 'invisible' : ''}`}>
          {Array.from({ length: 7 }, (_, i) => {
            const day = shift(monday, i)
            const active = keyFor(day) === keyFor(date)
            const plan = plans[keyFor(day)]
            const count = plan?.lifts.length ?? 0
            const summary = plan?.title || (count ? `${count} ${count === 1 ? 'exercise' : 'exercises'} planned` : '')
            return <button type="button" key={keyFor(day)} ref={(button) => { weekButtons.current[keyFor(day)] = button }} aria-label={`Open ${weekday.format(day)} workout${summary ? `: ${summary}` : ''}`} onClick={() => openDay(day)} style={{ animationDelay: `${(i + 1) * 85}ms` }} className={`${active ? pale : glass} flex min-h-[5.75rem]! md:min-h-32! w-full flex-col justify-center gap-1 !px-5 text-left text-base font-semibold leading-tight ${logoInFlight ? '' : 'motion-safe:animate-[dashboard-rise_700ms_cubic-bezier(.22,.75,.23,1)_backwards]'}`}>
              <span className="text-xl">{weekday.format(day)}</span>
              {summary && <span className="max-w-full text-sm wrap-break-word">{summary}</span>}
            </button>
          })}
        </div>
      </>}
      {mode === 'library' ? (
        <ExercisePicker heading={heading} onCancel={() => backToDay('library')} onCreate={(exercises) => {
          const added = exercises.map((item) => planLift(item))
          updateLifts((items) => [...items, ...added])
          setNotice(`${added.length} ${added.length === 1 ? 'exercise' : 'exercises'} added. Save to keep changes for this day.`)
          backToDay('library')
        }} />
      ) : mode === 'routines' ? (
        <ExploreRoutines heading={heading} catalog={library} day={weekday.format(date)} onBack={() => backToDay('routines')}
          onAdd={(name, exercises) => {
            const added = exercises.map((exercise) => planLift(exercise, true))
            setDraftPlan((current) => ({ title: current.title.trim() ? current.title : name, lifts: [...current.lifts, ...added] }))
            setNotice(`${name} added. Save to keep it for this day.`)
            backToDay('routines')
          }} />
      ) : mode === 'lotus' ? (
        <LotusAssistant
          heading={heading}
          catalog={library}
          currentDayKey={currentDayKey}
          currentDayLabel={weekday.format(date)}
          weekDays={weekDays}
          weekPlans={weekPlans}
          onSaveWorkout={(dayKey, routineTitle, exercises, mergeMode) => {
            const added = exercises.map((exercise) => planLift(exercise, true))
            const base = dayKey === currentDayKey ? draftPlan : (plans[dayKey] ?? emptyPlan)
            const updated: DayPlan = {
              title: mergeMode === 'replace' || !base.title.trim() ? routineTitle : base.title,
              lifts: mergeMode === 'replace' ? added : [...base.lifts, ...added],
            }
            saveForKey(dayKey, updated)
            if (dayKey === currentDayKey) {
              setDraftPlan(updated)
              setNotice(`Lotus updated your ${weekday.format(date)} routine.`)
            }
          }}
          onRemoveExercise={(dayKey, exerciseName) => {
            const base = dayKey === currentDayKey ? draftPlan : (plans[dayKey] ?? emptyPlan)
            const updated: DayPlan = {
              ...base,
              lifts: base.lifts.filter((lift) => lift.name !== exerciseName),
            }
            saveForKey(dayKey, updated)
            if (dayKey === currentDayKey) {
              setDraftPlan(updated)
              setNotice(`Lotus removed ${exerciseName}.`)
            }
          }}
          onClose={() => backToDay('lotus')}
        />
      ) : mode === 'history' ? (
        <div className="mt-4 grid gap-3">
          <button type="button" className={`${glass} min-h-11 justify-self-start px-3 text-sm font-bold`} onClick={() => {
            setNotice('')
            if (historyExercise && historyFrom === 'week') setHistoryExercise(null)
            else setMode(historyFrom)
          }}>{historyExercise && historyFrom === 'week' ? 'Back to workout history' : 'Back to workout'}</button>
          {historyExercise && historyFrom === 'day' && <button type="button" onClick={() => setHistoryExercise(null)} className="min-h-11 justify-self-start rounded-xl px-2 text-sm font-bold text-[#e2f9a8]">All workout history</button>}
          <WorkoutHistory key={historyExercise ?? 'all'} exercise={historyExercise} onExercise={setHistoryExercise} />
        </div>
      ) : mode === 'day' && (
        <>
        <form id="day-routine" className="mt-4 grid grid-cols-1 items-start gap-5 md:grid-cols-2 [&>label]:col-span-full [&>p]:col-span-full [&>article:only-of-type]:col-span-full" onSubmit={(event) => {
          event.preventDefault()
          if ((event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'log') void recordWorkout()
          else finishDay(true)
        }}>
          <label className="block">
            <span className={`${exerciseMuted} block text-sm font-semibold`}>{weekday.format(date)} workout</span>
            <span className="sr-only">Routine title</span>
            <input value={title} onChange={(event) => {
              const nextTitle = event.currentTarget.value
              setDraftPlan((current) => ({ ...current, title: nextTitle }))
            }} maxLength={80} placeholder="Routine title" className="min-h-11 w-full border-b border-[#f3efce45] py-2 text-lg font-extrabold placeholder:text-[#e4e5d1]" />
          </label>
          {lifts.length === 0 && <p className={`${exerciseMuted} text-sm`}>Add exercises or choose a template to plan this day’s workout.</p>}
          {lifts.map((item) => <RoutineExercise key={item.id} item={item}
            onHistory={() => openHistory('day', item.name)}
            onChange={(patch) => updateLifts((items) => items.map((lift) => lift.id === item.id ? { ...lift, ...patch } : lift))}
            onRemove={() => {
              updateLifts((items) => items.filter((lift) => lift.id !== item.id))
              routineButtons.current.library?.focus()
            }} />)}
          <div className="col-span-full grid grid-cols-1 items-center gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <button type="button" ref={(button) => { routineButtons.current.library = button }} onClick={() => openRoutineView('library')}
              className={`${exerciseFocus} ${pale} flex min-h-12 items-center justify-center gap-2 text-sm`}>
              <Icon name="plus" size={20} /> Add exercise
            </button>
            <button type="button" ref={(button) => { routineButtons.current.routines = button }} onClick={() => openRoutineView('routines')}
              className={`${exerciseFocus} ${glass} min-h-12 text-sm font-bold hover:bg-white/10`}>Explore routines</button>
            <LotusPromptLauncher onOpen={() => openRoutineView('lotus')} />
            {lifts.length > 0 && <button type="submit" value="log" disabled={logPending} className={`${exerciseFocus} ${glass} col-span-full flex min-h-11 items-center justify-center gap-2 text-sm font-bold hover:bg-[#dcdba640]`}><Icon name="check" size={18} /> {logPending ? 'Logging workout…' : 'Log workout'}</button>}
          </div>
        </form>
        {logError && <p role="alert" className="my-3 text-sm text-[#ffe2cb]">{logError}</p>}
        </>
      )}
      <p role="status" className={notice ? "mt-3 text-sm text-[#ebe8d4]" : "sr-only"}>{notice}</p>
    </main>
  )
}
