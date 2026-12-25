'use server'

import { exerciseLibrary } from '@/lib/exercise-library'
import {
  generateLotusReply,
  type CoachReply,
  type SavedDaySummary,
} from '@/lib/lotus-coach'

// Lotus runs here so the private program data never ships to the browser.
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '')
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
const asRecord = (value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null

function cleanPlans(value: unknown): SavedDaySummary[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 14).flatMap((raw) => {
    const day = asRecord(raw)
    if (!day) return []
    const exercises = (Array.isArray(day.exercises) ? day.exercises : []).slice(0, 100).flatMap((rawExercise) => {
      const exercise = asRecord(rawExercise)
      return exercise ? [{
        name: text(exercise.name, 120),
        muscle: text(exercise.muscle, 60),
        sets: count(exercise.sets),
        reps: text(exercise.reps, 20),
        kg: count(exercise.kg),
      }] : []
    })
    return [{ dayKey: text(day.dayKey, 40), dayLabel: text(day.dayLabel, 40), title: text(day.title, 120), exercises }]
  })
}

function cleanDays(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.slice(0, 14).flatMap((raw) => {
    const day = asRecord(raw)
    return day ? [{ key: text(day.key, 40), label: text(day.label, 40) }] : []
  })
}

export async function lotusReply(request: unknown): Promise<CoachReply> {
  const args = asRecord(request) ?? {}
  return generateLotusReply({
    input: text(args.input, 8000),
    catalog: exerciseLibrary,
    currentDayKey: text(args.currentDayKey, 40),
    weekDays: cleanDays(args.weekDays),
    weekPlans: cleanPlans(args.weekPlans),
  })
}
