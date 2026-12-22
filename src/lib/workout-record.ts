import catalog from '@/components/exercise-catalog.json'

export type WorkoutEntry = { date: string; title: string; exercises: ExerciseEntry[] }
export type ExerciseEntry = { name: string; exerciseKey: string; note: string; sets: { kg: number | null; reps: string }[] }
export type HistoryEntry = WorkoutEntry & { id: string }

const keys = new Map(catalog.map(([name, , , slug]) => [name.toLowerCase(), slug]))
const aliases: Record<string, string> = { 'squat': 'squat-barbell', 'push-ups': 'push-up' }
export function exerciseKey(name: string) {
  const normalized = name.trim().toLowerCase()
  return keys.get(normalized) ?? aliases[normalized] ?? `custom:${normalized}`
}

const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? value as Record<string, unknown> : {}

export function workoutInput(value: unknown): WorkoutEntry | null {
  const data = asObject(value)
  const { date, title, exercises } = data
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const day = new Date(`${date}T00:00:00Z`)
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return null
  if (typeof title !== 'string' || !title.trim() || title.length > 80) return null
  if (!Array.isArray(exercises) || !exercises.length || exercises.length > 60) return null
  const result: ExerciseEntry[] = []
  for (const raw of exercises) {
    const { name, note, sets } = asObject(raw)
    if (typeof name !== 'string' || !name.trim() || name.length > 100 || typeof note !== 'string' || note.length > 500) return null
    if (!Array.isArray(sets) || !sets.length || sets.length > 100) return null
    const cleanSets: ExerciseEntry['sets'] = []
    for (const rawSet of sets) {
      const { kg, reps } = asObject(rawSet)
      if (kg !== null && (typeof kg !== 'number' || !Number.isFinite(kg) || kg < 0 || kg > 999)) return null
      if (typeof reps !== 'string' || !/^[1-9]\d{0,2}( ?[-–] ?[1-9]\d{0,2})?$/.test(reps)) return null
      const [min, max] = reps.split(/[-–]/).map(Number)
      if (max !== undefined && min > max) return null
      cleanSets.push({ kg, reps: max === undefined ? String(min) : `${min}–${max}` })
    }
    result.push({ name: name.trim(), exerciseKey: exerciseKey(name), note: note.trim(), sets: cleanSets })
  }
  return { date, title: title.trim(), exercises: result }
}
