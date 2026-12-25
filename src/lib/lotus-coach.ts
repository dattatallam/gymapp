import 'server-only'
// The training programs are private: only Lotus reads them, and only on the server.
import programs from '@/components/explore-programs.json'

export type CoachExercise = {
  name: string
  image: string
  referenceImage?: string
  sets: number
  reps: string
  kg: number
  equipment: string
  muscle: string
  prescription?: string
}

export type SavedDaySummary = {
  dayKey: string
  dayLabel: string
  title: string
  exercises: { name: string; muscle: string; sets: number; reps: string; kg: number }[]
}

export type RecommendedRoutine = {
  id: string
  title: string
  subtitle: string
  reason: string
  exercises: CoachExercise[]
}

export type CoachAction =
  | {
      kind: 'saved'
      dayKey: string
      dayLabel: string
      title: string
      exercises: CoachExercise[]
      autoLog?: boolean
    }
  | {
      kind: 'removed'
      dayKey: string
      dayLabel: string
      exerciseName: string
    }

export type CoachReply = {
  text: string
  action?: CoachAction
  recommendations: RecommendedRoutine[]
}

type MusclePattern = 'push' | 'pull' | 'legs' | 'core' | 'cardio'

const ALIASES: [RegExp, string][] = [
  [/\bincline\b.*\b(db|dumbbell)\b.*\b(bench|press)\b|\b(db|dumbbell)\b.*\bincline\b.*\b(bench|press)\b/i, 'Incline Bench Press (Dumbbell)'],
  [/\bincline\b.*\b(bench|press)\b/i, 'Incline Bench Press (Barbell)'],
  [/\b(db|dumbbell)\b.*\b(bench|chest press)\b|\bbench\b.*\b(db|dumbbell)\b/i, 'Bench Press (Dumbbell)'],
  [/\b(bench press|flat bench|bench)\b/i, 'Bench Press (Barbell)'],
  [/\b(goblet squat|goblet squats)\b/i, 'Goblet Squat'],
  [/\b(db|dumbbell)\b.*\bsquats?\b|\bsquats?\b.*\b(db|dumbbell)\b/i, 'Squat (Dumbbell)'],
  [/\b(bodyweight|air)\b.*\bsquats?\b/i, 'Squat (Bodyweight)'],
  [/\b(split squat|bulgarian)\b/i, 'Split Squat (Dumbbell)'],
  [/\bsquats?\b/i, 'Squat (Barbell)'],
  [/\b(rdl|romanian deadlift)\b.*\b(db|dumbbell)\b|\b(db|dumbbell)\b.*\b(rdl|romanian deadlift)\b/i, 'Romanian Deadlift (Dumbbell)'],
  [/\b(rdl|romanian deadlift)\b/i, 'Romanian Deadlift (Barbell)'],
  [/\bdeadlifts?\b/i, 'Deadlift (Barbell)'],
  [/\b(db|dumbbell)\b.*\brows?\b|\brows?\b.*\b(db|dumbbell)\b/i, 'Dumbbell Row'],
  [/\b(barbell row|bent over row|bb row|rows?)\b/i, 'Bent Over Row (Barbell)'],
  [/\b(lat pulldown|pulldowns?|pull down)\b/i, 'Lat Pulldown (Cable)'],
  [/\b(seated row|cable row)\b/i, 'Seated Cable Row'],
  [/\b(pull[\s-]?ups?|chin[\s-]?ups?)\b/i, 'Pull Up'],
  [/\b(push[\s-]?ups?)\b/i, 'Push Up'],
  [/\b(db|dumbbell)\b.*\b(shoulder press|overhead press|ohp)\b|\b(shoulder press|overhead press)\b.*\b(db|dumbbell)\b/i, 'Shoulder Press (Dumbbell)'],
  [/\b(overhead press|ohp|shoulder press|military press)\b/i, 'Overhead Press (Barbell)'],
  [/\b(lateral raises?|side raises?)\b/i, 'Lateral Raise (Dumbbell)'],
  [/\b(hammer curls?)\b/i, 'Hammer Curl (Dumbbell)'],
  [/\b(bicep curls?|biceps? curls?|barbell curls?|curls?)\b/i, 'Bicep Curl (Dumbbell)'],
  [/\b(triceps? pushdowns?|rope pushdowns?|pushdowns?)\b/i, 'Triceps Rope Pushdown'],
  [/\b(triceps? extensions?|skull ?crushers?)\b/i, 'Triceps Extension (Dumbbell)'],
  [/\b(cable fly|chest fly|pec deck|flyes?)\b/i, 'Cable Fly Crossovers'],
  [/\b(face pulls?)\b/i, 'Face Pull'],
  [/\b(leg press)\b/i, 'Leg Press (Machine)'],
  [/\b(leg extension)\b/i, 'Leg Extension (Machine)'],
  [/\b(leg curl|hamstring curl)\b/i, 'Lying Leg Curl (Machine)'],
  [/\b(lunges?)\b/i, 'Reverse Lunge'],
  [/\b(glute bridge|hip thrust)\b/i, 'Glute Bridge'],
  [/\b(calf raises?|calves)\b/i, 'Standing Calf Raise'],
  [/\b(side plank)\b/i, 'Side Plank'],
  [/\b(planks?)\b/i, 'Plank'],
  [/\b(bicycle crunch)\b/i, 'Bicycle Crunch'],
  [/\b(crunches?|sit[\s-]?ups?)\b/i, 'Crunch'],
  [/\b(mountain climbers?)\b/i, 'Mountain Climber'],
  [/\b(jumping jacks?)\b/i, 'Jumping Jack'],
  [/\b(boxing|shadow ?boxing|heavy bag|bag work)\b/i, 'Boxing'],
  [/\b(running|jogging|run|treadmill)\b/i, 'Running'],
  [/\b(walking|walk)\b/i, 'Walking'],
  [/\b(dips?)\b/i, 'Chest Dip'],
]

const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
const SHORT_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

function classifyMuscle(muscle: string, name: string): MusclePattern {
  const text = `${muscle} ${name}`.toLowerCase()
  if (/cardio|boxing|running|walking|jumping|mountain|burpee|high knees/.test(text)) return 'cardio'
  if (/abdom|core|plank|crunch|hollow|bird dog|dead bug/.test(text)) return 'core'
  if (/quad|hamstring|glute|calv|squat|deadlift|lunge|leg press|leg curl|leg ext|thrust|bridge/.test(text)) return 'legs'
  if (/back|lat|bicep|trap|row|pull|curl|face pull|rear delt/.test(text)) return 'pull'
  return 'push'
}

function buildSessionExercises(
  programIndex: number,
  sessionIndex: number,
  catalog: CoachExercise[],
): CoachExercise[] {
  const program = programs[programIndex]
  const session = program?.sessions[sessionIndex]
  if (!program || !session) return []
  return session.moves.map((move) => {
    const found = catalog.find(({ name }) => name === move.name)
    const timed = /\b(?:s|min)\b/.test(move.target)
    const prescription = [
      `${move.sets} ${timed ? 'timed sets' : 'sets'} × ${move.target}${timed || move.target.includes('/') ? '' : ' reps'}`,
      move.rest !== null ? `Rest ${move.rest}s` : '',
    ].filter(Boolean).join(' · ')
    return {
      image: '',
      equipment: program.gear,
      muscle: '',
      ...found,
      name: move.name,
      kg: 0,
      sets: move.sets,
      reps: timed ? '' : move.target.split(' ')[0],
      prescription,
    }
  })
}

export function getAdaptiveRecommendations(
  weekPlans: SavedDaySummary[],
  catalog: CoachExercise[],
  preferenceText = '',
): RecommendedRoutine[] {
  const counts: Record<MusclePattern, number> = { push: 0, pull: 0, legs: 0, core: 0, cardio: 0 }
  const recentExercises: string[] = []
  for (const day of weekPlans) {
    for (const ex of day.exercises) {
      counts[classifyMuscle(ex.muscle, ex.name)] += 1
      recentExercises.push(ex.name.toLowerCase())
    }
  }

  const pref = preferenceText.toLowerCase()
  const results: RecommendedRoutine[] = []
  const addProgramSession = (programId: string, sessionMatcher: (name: string) => boolean, reason: string) => {
    const pIndex = programs.findIndex((p) => p.id === programId)
    if (pIndex < 0) return
    const program = programs[pIndex]
    let sIndex = program.sessions.findIndex((s) => sessionMatcher(s.name.toLowerCase()))
    if (sIndex < 0) sIndex = 0
    const session = program.sessions[sIndex]
    const id = `rec-${pIndex}-${sIndex}`
    const sessionName = session.name.replace(/\s+[ABC]$/, '')
    if (results.some((item) => item.id === id)) return
    results.push({
      id,
      title: `${sessionName.charAt(0).toUpperCase()}${sessionName.slice(1)} workout`,
      subtitle: `${program.gear} · ${program.levels.join(' / ')} · ${session.moves.length} exercises`,
      reason,
      exercises: buildSessionExercises(pIndex, sIndex, catalog),
    })
  }

  // Direct preference matching first
  if (/boxing|punch|shadow/.test(pref)) {
    addProgramSession('APP-27', () => true, 'Matched your boxing request with non-contact rounds and conditioning.')
  }
  if (/calisthenics|bar\b|bodyweight strength/.test(pref)) {
    addProgramSession('APP-28', () => true, 'Matched your calisthenics request with pull, push, and trunk control.')
  }
  if (/powerlift|sbd|heavy|max strength|strength/.test(pref)) {
    addProgramSession('APP-13', () => true, 'Focused on Squat, Bench, and Deadlift strength progression.')
  }
  if (/dumbbell|\bdb\b|home/.test(pref)) {
    addProgramSession('APP-05', () => true, 'Built for dumbbells only so you can train anywhere.')
  }
  if (/no equipment|bodyweight|travel/.test(pref)) {
    addProgramSession('APP-08', () => true, 'Zero-equipment bodyweight routine ready to go.')
  }
  if (/cardio|hiit|fat|lose weight|conditioning|sweat/.test(pref)) {
    addProgramSession('APP-17', () => true, 'High-pace conditioning circuit to build stamina and burn energy.')
  }
  if (/push|chest|shoulder|tricep/.test(pref)) {
    addProgramSession('APP-02', (name) => name.includes('push'), 'Targets chest, shoulders, and triceps.')
  }
  if (/pull|back|bicep|lat/.test(pref)) {
    addProgramSession('APP-02', (name) => name.includes('pull'), 'Balances your week with upper-back, lats, and biceps.')
  }
  if (/leg|lower|squat|glute|hamstring/.test(pref)) {
    addProgramSession('APP-02', (name) => name.includes('leg'), 'Focuses on quads, hamstrings, glutes, and calves.')
  }
  if (/full body|total body|everything|30 min|quick/.test(pref)) {
    addProgramSession('APP-09', () => true, 'Hits every major muscle group efficiently in one session.')
  }

  // Adaptive balance based on what the user has already trained this week
  if (results.length < 2) {
    const totalTrained = counts.push + counts.pull + counts.legs + counts.core + counts.cardio
    if (totalTrained === 0) {
      addProgramSession('APP-02', (n) => n.includes('push'), 'Great starter session to kick off your week.')
      addProgramSession('APP-09', () => true, 'Balanced full-body session if you prefer hitting everything today.')
    } else {
      // Pick the least trained major pattern among push, pull, legs
      const primary: MusclePattern[] = ['push', 'pull', 'legs']
      primary.sort((a, b) => counts[a] - counts[b])
      const nextTarget = primary[0]
      const mostTrained = primary[2]
      if (nextTarget === 'pull') {
        addProgramSession(
          'APP-02',
          (n) => n.includes('pull'),
          `You already put solid work into ${mostTrained}; Pull lets those muscles recover while building your back and biceps.`,
        )
      } else if (nextTarget === 'legs') {
        addProgramSession(
          'APP-02',
          (n) => n.includes('leg'),
          `Upper body is well covered this week — a Lower Body session keeps your split balanced.`,
        )
      } else {
        addProgramSession(
          'APP-02',
          (n) => n.includes('push'),
          `Since you already trained ${mostTrained}, Push day pairs nicely next without overloading recovery.`,
        )
      }
      if (counts.cardio === 0) {
        addProgramSession('APP-27', () => true, 'Add a light boxing conditioning session on a recovery day.')
      } else {
        addProgramSession('APP-09', () => true, 'Full-body follow-up to round out your weekly volume.')
      }
    }
  }

  // Avoid suggesting a routine that is identical to the last logged exercise set if alternatives exist
  return results.slice(0, 2).map((rec) => ({
    ...rec,
    reason: recentExercises.length && rec.exercises.every((e) => recentExercises.includes(e.name.toLowerCase()))
      ? 'Progressive repeat — keep technique crisp and add 1 rep or a small weight jump.'
      : rec.reason,
  }))
}

// A clause made only of muscle-group / split words ("I did push day", "chest and triceps") names no single
// exercise, so it must not fuzzy-match one (e.g. "push" -> Push Up). The split presets handle it instead.
const GROUP_ONLY = /^(?:(?:i|did|just|finished|completed|trained|hit|worked|out|a|my|some|on|\w*day|session|workout|push|pull|legs?|lower|upper|body|full|total|chest|back|shoulders?|arms?|biceps?|triceps?|core|abs|glutes?|hamstrings?|quads?|cardio|hiit|conditioning|calisthenics)\b[\s,.!]*)+$/i

function matchCatalogExercise(clause: string, catalog: CoachExercise[]): CoachExercise | null {
  const clean = clause.toLowerCase().trim()
  if (GROUP_ONLY.test(clean)) return null
  for (const [pattern, targetName] of ALIASES) {
    if (pattern.test(clean)) {
      const exact = catalog.find((item) => item.name.toLowerCase() === targetName.toLowerCase())
      if (exact) return exact
    }
  }

  // Token overlap fallback against full exercise catalog
  const stop = new Set(['i', 'did', 'done', 'finished', 'completed', 'trained', 'worked', 'out', 'workout', 'today', 'yesterday', 'tomorrow', 'with', 'for', 'of', 'at', 'sets', 'set', 'reps', 'rep', 'kg', 'kgs', 'lbs', 'lb', 'my', 'on', 'the', 'a', 'an', 'and', 'then', 'add', 'log', 'save', 'put', 'please', 'some', 'light', 'heavy'])
  const tokens = clean.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length > 2 && !/^\d+$/.test(t) && !stop.has(t))
  if (!tokens.length) return null

  let best: { item: CoachExercise; score: number } | null = null
  for (const item of catalog) {
    const name = item.name.toLowerCase()
    let score = 0
    for (const token of tokens) {
      const singular = token.endsWith('s') ? token.slice(0, -1) : token
      if (name.includes(token) || (singular.length > 2 && name.includes(singular))) score += 2
    }
    if (score >= 2 && (!best || score > best.score || (score === best.score && item.name.length < best.item.name.length))) {
      best = { item, score }
    }
  }
  return best?.item ?? null
}

function parsePrescription(clause: string, fallback: CoachExercise): { sets: number; reps: string; kg: number; prescription?: string } {
  let sets = fallback.sets || 3
  let reps = fallback.reps || '10'
  let kg = 0
  let timedNote = ''

  const setRep = clause.match(/(\d{1,2})\s*(?:x|×|sets?\s*(?:of\s*)?)\s*(\d{1,3}(?:\s*[-–]\s*\d{1,3})?)\s*(s|sec|secs|seconds|min|mins|minutes)?/i)
  if (setRep) {
    sets = Math.min(12, Math.max(1, Number(setRep[1])))
    if (setRep[3]) {
      const unit = setRep[3].toLowerCase().startsWith('m') ? 'min' : 's'
      timedNote = `${sets} timed sets × ${setRep[2]} ${unit}`
      reps = ''
    } else {
      reps = setRep[2].replace(/\s+/g, '')
    }
  } else {
    const onlySets = clause.match(/(\d{1,2})\s*sets?/i)
    const onlyReps = clause.match(/(\d{1,3}(?:[-–]\d{1,3})?)\s*reps?/i)
    if (onlySets) sets = Math.min(12, Math.max(1, Number(onlySets[1])))
    if (onlyReps) reps = onlyReps[1]
  }

  const weightKg = clause.match(/(\d{1,3}(?:\.\d+)?)\s*k(?:g|gs|ilos?)\b/i)
  const weightLb = clause.match(/(\d{1,3}(?:\.\d+)?)\s*(?:lb|lbs|pounds?)\b/i)
  if (weightKg) kg = Math.min(500, Math.round(Number(weightKg[1]) * 10) / 10)
  else if (weightLb) kg = Math.min(500, Math.round(Number(weightLb[1]) * 0.453592))

  return {
    sets,
    reps,
    kg,
    prescription: timedNote || `${sets} sets × ${reps} reps${kg > 0 ? ` · ${kg} kg` : ''}`,
  }
}

function resolveTargetDay(
  text: string,
  currentDayKey: string,
  weekDays: { key: string; label: string }[],
): { key: string; label: string } {
  const lower = text.toLowerCase()
  const currentIndex = Math.max(0, weekDays.findIndex((d) => d.key === currentDayKey))

  if (/\byesterday\b/.test(lower) && currentIndex > 0) return weekDays[currentIndex - 1]
  if (/\btomorrow\b/.test(lower) && currentIndex < weekDays.length - 1) return weekDays[currentIndex + 1]

  for (let i = 0; i < WEEKDAYS.length; i++) {
    if (new RegExp(`\\b(${WEEKDAYS[i]}|${SHORT_DAYS[i]})\\b`, 'i').test(lower)) {
      const found = weekDays[i]
      if (found) return found
    }
  }
  return weekDays[currentIndex] ?? { key: currentDayKey, label: 'Today' }
}

function inferWorkoutTitle(exercises: CoachExercise[], rawText: string): string {
  const lower = rawText.toLowerCase()
  if (/\bpush\b/.test(lower)) return 'Push Workout'
  if (/\bpull\b/.test(lower)) return 'Pull Workout'
  if (/\bleg|lower\b/.test(lower)) return 'Leg Day'
  if (/\bchest\b/.test(lower)) return 'Chest & Push'
  if (/\bback\b/.test(lower)) return 'Back & Pull'
  if (/\barm|bicep|tricep\b/.test(lower)) return 'Arms Session'
  if (/\bshoulder\b/.test(lower)) return 'Shoulders'
  if (/\bboxing\b/.test(lower)) return 'Boxing Session'
  if (/\bcalisthenics\b/.test(lower)) return 'Calisthenics Session'
  if (/\bfull body\b/.test(lower)) return 'Full Body'
  if (/\bcore|abs\b/.test(lower)) return 'Core Session'

  const patterns = new Set(exercises.map((e) => classifyMuscle(e.muscle, e.name)))
  if (patterns.size >= 3) return 'Full Body Session'
  if (patterns.has('legs') && patterns.size === 1) return 'Lower Body'
  if (patterns.has('push') && !patterns.has('pull') && !patterns.has('legs')) return 'Push Session'
  if (patterns.has('pull') && !patterns.has('push') && !patterns.has('legs')) return 'Pull Session'
  if (patterns.has('cardio')) return 'Conditioning Session'
  return 'Lotus Saved Workout'
}

// Lotus only recommends routines when the user asks for one.
const ASKS_FOR_RECOMMENDATION = /\b(recommend\w*|suggest\w*|what should|what (?:can|do) i (?:train|do)|plan|routines?|workouts?|sessions?|give me|ideas?|options?)\b/i

export function generateLotusReply({
  input,
  catalog,
  currentDayKey,
  weekDays,
  weekPlans,
}: {
  input: string
  catalog: CoachExercise[]
  currentDayKey: string
  weekDays: { key: string; label: string }[]
  weekPlans: SavedDaySummary[]
}): CoachReply {
  const trimmed = input.trim()
  const lower = trimmed.toLowerCase()
  const target = resolveTargetDay(trimmed, currentDayKey, weekDays)

  // 1. Handle removing an exercise from the active routine
  if (/^(remove|delete|drop)\b/.test(lower)) {
    const activeDay = weekPlans.find((d) => d.dayKey === target.key)
    const matched = matchCatalogExercise(trimmed, catalog)
    const existing = activeDay?.exercises.find(
      (ex) => (matched && ex.name === matched.name) || lower.includes(ex.name.toLowerCase().split(' (')[0]),
    )
    if (existing) {
      return {
        text: `Remove ${existing.name} from your ${target.label} routine? Tap Remove to confirm, or say yes.`,
        action: { kind: 'removed', dayKey: target.key, dayLabel: target.label, exerciseName: existing.name },
        recommendations: [],
      }
    }
    return {
      text: `I couldn't find that exercise on ${target.label}. Tell me the exact movement you want to remove, or tell me what you trained and I'll update the routine.`,
      recommendations: [],
    }
  }

  // 2. Detect workout logging / "I did..." / "Add..."
  const isLogging = /\b(i did|i just did|i finished|i completed|i trained|i hit|i worked|did some|log|save|add)\b/i.test(lower)
    || /\b\d+\s*(?:x|×|sets?)\s*\d+/i.test(lower)
    || /\b\d+\s*k(?:g|gs)\b/i.test(lower)

  const clauses = trimmed.split(/(?:,|;|\n|\band\b|\bthen\b|\+|&)/i).map((c) => c.trim()).filter(Boolean)
  const parsedExercises: CoachExercise[] = []

  if (isLogging) {
    for (const clause of clauses) {
      const found = matchCatalogExercise(clause, catalog)
      if (found && !parsedExercises.some((e) => e.name === found.name)) {
        const rx = parsePrescription(clause, found)
        parsedExercises.push({
          ...found,
          sets: rx.sets,
          reps: rx.reps,
          kg: rx.kg,
          prescription: rx.prescription,
        })
      }
    }

    // If user said e.g. "I did push day" / "I did chest and triceps" / "I did legs" without naming exercises
    if (!parsedExercises.length && /\b(i did|finished|completed|trained|hit)\b/i.test(lower)) {
      const splitPreset: [RegExp, string, string[]][] = [
        [/\b(push|chest|shoulders?|triceps?)\b/i, 'Push Workout', ['Bench Press (Barbell)', 'Shoulder Press (Dumbbell)', 'Triceps Rope Pushdown']],
        [/\b(pull|back|biceps?|lats?)\b/i, 'Pull Workout', ['Lat Pulldown (Cable)', 'Dumbbell Row', 'Hammer Curl (Dumbbell)']],
        [/\b(leg|legs|lower|quad|glute|hamstring)\b/i, 'Leg Day', ['Squat (Barbell)', 'Romanian Deadlift (Dumbbell)', 'Standing Calf Raise']],
        [/\b(full body|total body)\b/i, 'Full Body', ['Squat (Barbell)', 'Bench Press (Barbell)', 'Dumbbell Row']],
        [/\b(boxing)\b/i, 'Boxing Session', ['Walking', 'Boxing', 'Plank']],
        [/\b(calisthenics)\b/i, 'Calisthenics Session', ['Pull Up', 'Push Up', 'Inverted Row', 'Plank']],
        [/\b(core|abs)\b/i, 'Core Session', ['Plank', 'Crunch', 'Bicycle Crunch']],
        [/\b(cardio|hiit|conditioning)\b/i, 'Conditioning Session', ['Jumping Jack', 'Mountain Climber', 'High Knees']],
      ]
      for (const [pattern, title, names] of splitPreset) {
        if (pattern.test(lower)) {
          for (const exName of names) {
            const item = catalog.find((c) => c.name === exName)
            if (item) parsedExercises.push({ ...item, kg: 0, prescription: `${item.sets} sets × ${item.reps} reps` })
          }
          if (parsedExercises.length) {
            const simulatedPlans: SavedDaySummary[] = [
              ...weekPlans.filter((d) => d.dayKey !== target.key),
              {
                dayKey: target.key,
                dayLabel: target.label,
                title,
                exercises: parsedExercises.map((e) => ({ name: e.name, muscle: e.muscle, sets: e.sets, reps: e.reps, kg: e.kg })),
              },
            ]
            return {
              text: `Nice work on that ${title.toLowerCase()}! I don't know your exact exercises, so these are my best guess. Is this right? Tap Save to add them to your ${target.label} routine, or tell me the exact exercises.`,
              action: { kind: 'saved', dayKey: target.key, dayLabel: target.label, title, exercises: parsedExercises },
              recommendations: [],
            }
          }
        }
      }
    }

    if (parsedExercises.length) {
      const title = inferWorkoutTitle(parsedExercises, trimmed)
      const simulatedPlans: SavedDaySummary[] = [
        ...weekPlans.filter((d) => d.dayKey !== target.key),
        {
          dayKey: target.key,
          dayLabel: target.label,
          title,
          exercises: parsedExercises.map((e) => ({ name: e.name, muscle: e.muscle, sets: e.sets, reps: e.reps, kg: e.kg })),
        },
      ]
      const summary = parsedExercises
        .map((e) => `${e.name} (${e.sets}×${e.reps || 'timed'}${e.kg ? ` @ ${e.kg}kg` : ''})`)
        .join(', ')
      return {
        text: `Solid session! I found ${summary}. Is this right? Tap Save to add it to your ${target.label} routine, or tell me what to change.`,
        action: { kind: 'saved', dayKey: target.key, dayLabel: target.label, title, exercises: parsedExercises },
        recommendations: [],
      }
    }

    // They said they trained but named no exercise Lotus recognizes: ask instead of guessing or recommending.
    if (/\b(i did|i just did|i finished|i completed|i trained|i hit|i worked|did some)\b/i.test(lower)) {
      return {
        text: `Nice work! Which exact exercises did you do? Tell me each one with sets, reps, and weight — for example "bench press 3x8 60kg, dumbbell row 3x10" — and I'll save them to your ${target.label} routine.`,
        recommendations: [],
      }
    }
  }

  // 3. Recovery / soreness / fatigue / coaching questions
  if (/\b(sore|tired|fatigued|exhausted|recovery|rest day|hurt|pain)\b/i.test(lower)) {
    const asked = ASKS_FOR_RECOMMENDATION.test(lower)
    return {
      text: `Listen to your body — if you're feeling beat up or sore, keep today light at 25–40% fewer sets with 3+ reps in reserve, or take an active recovery walk and mobility work. Stop immediately for any sharp pain. ${asked ? 'Here are two lighter options if you still want to move:' : 'Ask me for a light session if you still want to move.'}`,
      recommendations: asked ? getAdaptiveRecommendations(weekPlans, catalog, 'bodyweight') : [],
    }
  }

  if (/\b(progress|overload|heavier|weight|reps|sets|rir|how many)\b/i.test(lower)) {
    return {
      text: `Keep 2–3 reps in reserve on your working sets. Once you hit the top of your rep range cleanly across all sets, bump the load by the smallest increment next session and start back at the lower rep target. Every 4th week, trim sets by about a third to recover.`,
      recommendations: [],
    }
  }

  // 4. Recommendation / planning request — only when asked
  if (!ASKS_FOR_RECOMMENDATION.test(lower)) {
    return {
      text: `Tell me what you trained and I'll log it to your ${target.label} routine, or ask me for a workout whenever you want a recommendation.`,
      recommendations: [],
    }
  }
  const recs = getAdaptiveRecommendations(weekPlans, catalog, trimmed)
  const plannedCount = weekPlans.filter((d) => d.exercises.length > 0).length
  const intro = plannedCount > 0
    ? `Based on the ${plannedCount} ${plannedCount === 1 ? 'workout' : 'workouts'} already on your week, here is what fits best next. Tap any recommendation to save it straight into your ${target.label} routine:`
    : `Here are my top picks for ${target.label}. Tap any routine below to save it into your planner, or just tell me what exercises you already did and I'll log and adapt your week:`

  return { text: intro, recommendations: recs }
}
