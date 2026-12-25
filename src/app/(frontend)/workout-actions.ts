import { workoutInput, type HistoryEntry } from '@/lib/workout-record'
import { accountFromUser, currentUser, supabase } from '@/lib/supabase-browser'

const PAGE_SIZE = 15
const missingTable = (code?: string) => code === 'PGRST205' || code === '42P01'

export async function getAccountStatus(): Promise<{ account: { name: string; email: string } | null }> {
  try {
    const user = await currentUser()
    return { account: user ? accountFromUser(user) : null }
  } catch {
    return { account: null }
  }
}

type HistoryResult = { entries: HistoryEntry[]; hasMore: boolean } | { error: string; signIn?: boolean }

export async function loadWorkoutHistory(key?: string, page = 1): Promise<HistoryResult> {
  if ((key !== undefined && (typeof key !== 'string' || key.length > 110)) ||
      !Number.isSafeInteger(page) || page < 1) return { error: 'Invalid history request.' }
  try {
    const user = await currentUser()
    if (!user) return { signIn: true, error: 'Sign in to see your private workout history.' }
    const start = (page - 1) * PAGE_SIZE
    let query = supabase().from('stillroom_workouts').select('id, date, title, exercises').eq('owner_id', user.id)
    if (key) query = query.contains('exercises', [{ exerciseKey: key }])
    const { data, error } = await query.order('date', { ascending: false }).order('created_at', { ascending: false })
      .order('id', { ascending: false }).range(start, start + PAGE_SIZE)
    if (missingTable(error?.code)) return { error: 'Workout storage is not set up yet. Run the Stillroom SQL setup in Supabase.' }
    if (error) throw error
    const entries: HistoryEntry[] = data.slice(0, PAGE_SIZE).flatMap((row) => {
      const workout = workoutInput(row)
      return workout ? [{
        ...workout,
        id: String(row.id),
        exercises: workout.exercises.filter((item) => !key || item.exerciseKey === key),
      }] : []
    })
    return { entries, hasMore: data.length > PAGE_SIZE }
  } catch {
    return { error: 'Could not load workout history. Please try again.' }
  }
}

export async function logWorkout(input: unknown): Promise<{ ok: true } | { error: string; signIn?: boolean }> {
  const workout = workoutInput(input)
  if (!workout) return { error: 'Enter valid reps (or a range like 8–12) and an optional weight for each set you want to log.' }
  try {
    const user = await currentUser()
    if (!user) return { error: 'Sign in to log this workout.', signIn: true }
    const { error } = await supabase().from('stillroom_workouts').insert({ ...workout, owner_id: user.id })
    if (missingTable(error?.code)) return { error: 'Workout storage is not set up yet. Run the Stillroom SQL setup in Supabase.' }
    if (error) throw error
    return { ok: true }
  } catch {
    return { error: 'Could not log this workout. Your routine is still open; try again.' }
  }
}
