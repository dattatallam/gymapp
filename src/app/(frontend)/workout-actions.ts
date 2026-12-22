'use server'

import { appAuth } from '@/lib/app-auth'
import { getPayloadClient } from '@/lib/payload'
import { workoutInput, type HistoryEntry } from '@/lib/workout-record'

export async function getAccountStatus(): Promise<{ account: { name: string; email: string } | null }> {
  try {
    const user = await appAuth.currentUser()
    return { account: user ? { name: user.name ?? '', email: user.email } : null }
  } catch {
    return { account: null }
  }
}

type HistoryResult = { entries: HistoryEntry[]; hasMore: boolean } | { error: string; signIn?: boolean }

export async function loadWorkoutHistory(key?: string, page = 1): Promise<HistoryResult> {
  if ((key !== undefined && (typeof key !== 'string' || key.length > 110)) ||
      !Number.isSafeInteger(page) || page < 1) return { error: 'Invalid history request.' }
  try {
    const user = await appAuth.currentUser()
    if (!user) return { signIn: true, error: 'Sign in to see your private workout history.' }
    const payload = await getPayloadClient()
    const result = await payload.find({
      collection: 'workouts', user, overrideAccess: false, depth: 0, limit: 15, page, sort: ['-date', '-createdAt'],
      where: key ? { 'exercises.exerciseKey': { equals: key } } : undefined,
    })
    const entries: HistoryEntry[] = result.docs.map((doc) => ({
      id: String(doc.id), date: doc.date, title: doc.title,
      exercises: (doc.exercises ?? []).filter((item) => !key || item.exerciseKey === key).map((item) => ({
        name: item.name, exerciseKey: item.exerciseKey, note: item.note ?? '',
        sets: (item.sets ?? []).map(({ kg, reps }) => ({ kg: kg ?? null, reps })),
      })),
    }))
    return { entries, hasMore: result.hasNextPage }
  } catch {
    return { error: 'Could not load workout history. Please try again.' }
  }
}

export async function logWorkout(input: unknown): Promise<{ ok: true } | { error: string; signIn?: boolean }> {
  const workout = workoutInput(input)
  if (!workout) return { error: 'Enter valid reps (or a range like 8–12) and an optional weight for each set you want to log.' }
  try {
    const user = await appAuth.currentUser()
    if (!user) return { error: 'Sign in to log this workout.', signIn: true }
    const payload = await getPayloadClient()
    await payload.create({ collection: 'workouts', data: workout, user, overrideAccess: false })
    return { ok: true }
  } catch {
    return { error: 'Could not log this workout. Your routine is still open; try again.' }
  }
}
