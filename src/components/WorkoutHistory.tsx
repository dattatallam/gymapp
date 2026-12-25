import { useEffect, useState } from 'react'
import { accountRequest, SIGNED_OUT_EVENT } from './SignInPage'
import { loadWorkoutHistory } from '@/app/(frontend)/workout-actions'
import { exerciseKey, type HistoryEntry } from '@/lib/workout-record'

const card = 'rounded-2xl border border-[#f3efce39] bg-[#dcdba626] p-3.5'
const secondary = 'min-h-11 rounded-xl border border-[#f3efce39] bg-[#dcdba626] px-3 text-sm font-semibold'
const dateLabel = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })

export default function WorkoutHistory({ exercise, onExercise }: { exercise: string | null; onExercise: (name: string) => void }) {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [page, setPage] = useState(1)
  const [revision, refresh] = useState(0)
  const [more, setMore] = useState(false)
  const [pending, setPending] = useState(true)
  const [error, setError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  useEffect(() => {
    let active = true
    void loadWorkoutHistory(exercise ? exerciseKey(exercise) : undefined, page).then((result) => {
      if (!active) return
      if ('error' in result) {
        if (result.signIn) window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
        else setError(result.error)
      } else {
        setEntries((current) => page === 1 ? result.entries : [...current, ...result.entries.filter((item) => !current.some(({ id }) => id === item.id))])
        setMore(result.hasMore)
      }
      setPending(false)
    }).catch(() => { if (active) { setError('Could not load history. Please try again.'); setPending(false) } })
    return () => { active = false }
  }, [exercise, page, revision])

  return (
    <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 [&>:not(article)]:col-span-full [&>article:only-of-type]:col-span-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm text-[#e4e5d1]">{exercise ? `Past sets for ${exercise}` : 'Completed workouts, newest first.'}</p>
        {!pending && !error && <button type="button" className={secondary} disabled={signingOut} onClick={async () => {
          setSigningOut(true)
          const result = await accountRequest({ action: 'logout' })
          setSigningOut(false)
          if ('error' in result) setError(result.error)
          else window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
        }}>Sign out</button>}
      </div>
      {entries.map((entry) => (
        <article className={card} key={entry.id}>
          <time dateTime={entry.date} className="text-sm font-semibold text-[#e4e5d1]">{dateLabel.format(new Date(`${entry.date}T00:00:00Z`))}</time>
          <h2 className="mt-1 text-base font-extrabold wrap-break-word">{entry.title}</h2>
          <ul className="mt-2 divide-y divide-[#f3efce39]">
            {entry.exercises.map((item, index) => (
              <li key={`${item.exerciseKey}-${index}`} className="py-2">
                {exercise ? <h3 className="text-sm font-bold text-[#e2f9a8]">{item.name}</h3> :
                  <button type="button" className="min-h-11 text-left text-sm font-bold text-[#e2f9a8] underline-offset-4 hover:underline" onClick={() => onExercise(item.name)}>{item.name}</button>}
                <ol className="grid gap-1 text-sm text-[#f4f1df]">
                  {item.sets.map(({ kg, reps }, set) => <li key={set}>Set {set + 1}: {reps} {reps === '1' ? 'rep' : 'reps'}{kg === null ? '' : ` · ${kg} kg`}</li>)}
                </ol>
                {item.note && <p className="mt-2 text-sm wrap-break-word whitespace-pre-line text-[#e4e5d1]">{item.note}</p>}
              </li>
            ))}
          </ul>
        </article>
      ))}
      {pending && <p role="status" className="text-sm text-[#e4e5d1]">Loading history…</p>}
      {error && <div className={card}><p role="alert" className="text-sm text-[#ffe2cb]">{error}</p><button type="button" className={`${secondary} mt-2`} onClick={() => { setError(''); setPending(true); refresh((value) => value + 1) }}>Try again</button></div>}
      {!pending && !error && entries.length === 0 && <p className={`${card} text-sm`}>{exercise ? 'No sets logged for this exercise yet.' : 'No workouts logged yet. Open a workout day, enter your completed sets, and tap Log workout.'}</p>}
      {!pending && !error && more && <button type="button" className={secondary} onClick={() => { setPending(true); setPage((value) => value + 1) }}>Load older workouts</button>}
    </div>
  )
}
