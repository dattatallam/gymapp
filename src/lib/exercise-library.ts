import exerciseCatalog from '@/components/exercise-catalog.json'

export type Exercise = { name: string; image: string; referenceImage?: string; sets: number; reps: string; kg: number; equipment: string; muscle: string; prescription?: string }
const exerciseDefaults: Exercise[] = [
  { name: 'Bench Press (Barbell)', image: 'bench', sets: 3, reps: '8–10', kg: 80, equipment: 'Barbell', muscle: 'Chest' },
  { name: 'Bench Press (Dumbbell)', image: '', sets: 3, reps: '10', kg: 0, equipment: 'Dumbbell', muscle: 'Chest' },
  { name: 'Bent Over Row (Barbell)', image: '', sets: 3, reps: '10', kg: 0, equipment: 'Barbell', muscle: 'Upper Back' },
  { name: 'Bicep Curl (Dumbbell)', image: '', sets: 3, reps: '12', kg: 0, equipment: 'Dumbbell', muscle: 'Biceps' },
  { name: 'Cable Fly Crossovers', image: '', sets: 3, reps: '12', kg: 0, equipment: 'Cable', muscle: 'Chest' },
  { name: 'Deadlift (Barbell)', image: 'deadlift', sets: 3, reps: '5', kg: 120, equipment: 'Barbell', muscle: 'Glutes' },
  { name: 'Face Pull', image: '', sets: 3, reps: '12', kg: 0, equipment: 'Cable', muscle: 'Shoulders' },
  { name: 'Squat', image: 'squat', sets: 3, reps: '8', kg: 100, equipment: 'Barbell', muscle: 'Quads' },
  { name: 'Push-ups', image: '', sets: 3, reps: '12', kg: 0, equipment: 'Bodyweight', muscle: 'Chest' },
  { name: 'Dumbbell Row', image: '', sets: 3, reps: '10', kg: 0, equipment: 'Dumbbell', muscle: 'Upper Back' },
]
const [, , , , , , , squat, pushUps] = exerciseDefaults
const defaultsByName = new Map(exerciseDefaults.map((item) => [item.name, item]))
defaultsByName.set('Squat (Barbell)', squat)
defaultsByName.set('Push Up', pushUps)
export const exerciseLibrary: Exercise[] = exerciseCatalog.map(([name, muscle, equipment, slug]) => {
  const defaults = defaultsByName.get(name)
  return { name, muscle, equipment, image: defaults?.image ?? '', referenceImage: `exercise-catalog/${slug}.webp`, sets: defaults?.sets ?? 3, reps: defaults?.reps ?? '10', kg: defaults?.kg ?? 0 }
})
