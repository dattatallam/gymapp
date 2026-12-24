'use client'

import Image from 'next/image'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { logWorkout } from '@/app/(frontend)/workout-actions'
import {
  generateLotusReply,
  getAdaptiveRecommendations,
  type CoachAction,
  type CoachExercise,
  type RecommendedRoutine,
  type SavedDaySummary,
} from '@/lib/lotus-coach'
import { SIGNED_OUT_EVENT } from './SignInPage'

type Attachment = {
  id: string
  name: string
  kind: 'photo' | 'file'
  sizeLabel: string
  previewUrl?: string
  textContent?: string
}

type ChatMessage = {
  id: string
  role: 'user' | 'lotus'
  text: string
  attachments?: Attachment[]
  action?: CoachAction
  recommendations?: RecommendedRoutine[]
}

type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

const STORAGE_KEY = 'lotus-ai-chat-v1'
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime'
const pillSurface = 'border border-white/15 bg-[linear-gradient(180deg,#232920f0,#121611f7)] shadow-[inset_0_1px_1px_#ffffff24,0_10px_28px_#00000085] backdrop-blur-xl'
const cardSurface = 'rounded-2xl border border-[#f3efce35] bg-[#222b1ce6] shadow-[inset_0_1px_0_#ffffff12]'

const STARTER_PROMPTS = [
  'I did bench press 3x8 60kg and dumbbell row 3x10',
  'What should I train next?',
  'Recommend a beginner dumbbell routine',
  'Give me a boxing or conditioning workout',
]

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function LotusPromptLauncher({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open Lotus AI personal assistant"
      className={`${focus} ${pillSurface} flex min-h-13 w-full items-center gap-3 rounded-full px-4 text-left text-cream transition hover:border-lime/40`}
    >
      <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center text-cream/90">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#d8dec8]">Ask Lotus</span>
      <span aria-hidden="true" className="flex shrink-0 items-center gap-3 text-cream/90">
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
          <path d="M4 12v0M8 8v8M12 5v14M16 8v8M20 12v0" />
        </svg>
      </span>
    </button>
  )
}

export default function LotusAssistant({
  heading,
  catalog,
  currentDayKey,
  currentDayLabel,
  weekDays,
  weekPlans,
  onSaveWorkout,
  onRemoveExercise,
  onClose,
}: {
  heading: RefObject<HTMLHeadingElement | null>
  catalog: CoachExercise[]
  currentDayKey: string
  currentDayLabel: string
  weekDays: { key: string; label: string }[]
  weekPlans: SavedDaySummary[]
  onSaveWorkout: (dayKey: string, title: string, exercises: CoachExercise[], mode: 'merge' | 'replace') => void
  onRemoveExercise: (dayKey: string, exerciseName: string) => void
  onClose: () => void
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (typeof window === 'undefined') return []
    try {
      const stored = window.sessionStorage.getItem(STORAGE_KEY)
      if (stored) return JSON.parse(stored) as ChatMessage[]
    } catch {
      // Ignore storage read errors
    }
    return []
  })
  const [input, setInput] = useState('')
  const [pendingFiles, setPendingFiles] = useState<Attachment[]>([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceNote, setVoiceNote] = useState('')
  const [appliedIds, setAppliedIds] = useState<Record<string, string>>({})
  const [loggedIds, setLoggedIds] = useState<Record<string, 'pending' | 'done' | string>>({})
  const threadEnd = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)

  const liveRecommendations = getAdaptiveRecommendations(weekPlans, catalog)

  useEffect(() => {
    try {
      const serializable = messages.slice(-24).map(({ attachments, ...rest }) => ({
        ...rest,
        attachments: attachments?.map(({ previewUrl: _preview, ...meta }) => meta),
      }))
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(serializable))
    } catch {
      // Ignore storage quota errors
    }
  }, [messages])

  useEffect(() => {
    threadEnd.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length])

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop()
    }
  }, [])

  async function handleFilesSelected(fileList: FileList | null, preferredKind: 'photo' | 'file') {
    if (!fileList?.length) return
    setMenuOpen(false)
    const added: Attachment[] = []
    for (const file of Array.from(fileList).slice(0, 4)) {
      const isImage = file.type.startsWith('image/') || preferredKind === 'photo'
      let previewUrl: string | undefined
      let textContent: string | undefined
      if (isImage && file.type.startsWith('image/')) {
        previewUrl = URL.createObjectURL(file)
      } else if (/\.(txt|csv|json|md)$/i.test(file.name) || file.type.startsWith('text/')) {
        try {
          textContent = (await file.text()).slice(0, 4000)
        } catch {
          // Ignore unreadable text
        }
      }
      added.push({
        id: crypto.randomUUID(),
        name: file.name,
        kind: isImage ? 'photo' : 'file',
        sizeLabel: formatFileSize(file.size),
        previewUrl,
        textContent,
      })
    }
    setPendingFiles((prev) => [...prev, ...added].slice(0, 6))
    inputRef.current?.focus()
  }

  function sendPrompt(rawText: string) {
    const text = rawText.trim()
    const attached = pendingFiles
    if (!text && !attached.length) return
    setMenuOpen(false)
    setVoiceNote('')
    setInput('')
    setPendingFiles([])

    const combinedText = [
      text,
      ...attached.map((file) => file.textContent).filter(Boolean),
    ].filter(Boolean).join('\n')

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: text || `Attached ${attached.map((f) => f.name).join(', ')}`,
      attachments: attached.length ? attached : undefined,
    }
    const reply = generateLotusReply({
      input: combinedText || 'recommend a workout',
      catalog,
      currentDayKey,
      weekDays,
      weekPlans,
    })

    let replyText = reply.text
    if (attached.length && !reply.action) {
      const names = attached.map((f) => f.name).join(', ')
      const hasPhoto = attached.some((f) => f.kind === 'photo')
      replyText = hasPhoto
        ? `Got your ${attached.length === 1 ? 'photo' : 'attachments'} (${names}). Tell me the exercises or weights from it and I will save them straight into your ${currentDayLabel} routine, or pick one of these recommendations:`
        : `Got your ${attached.length === 1 ? 'file' : 'files'} (${names}). ${reply.text}`
    }

    if (reply.action?.kind === 'saved') {
      onSaveWorkout(reply.action.dayKey, reply.action.title, reply.action.exercises, 'merge')
    } else if (reply.action?.kind === 'removed') {
      onRemoveExercise(reply.action.dayKey, reply.action.exerciseName)
    }

    const lotusMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'lotus',
      text: replyText,
      action: reply.action,
      recommendations: reply.recommendations,
    }
    setMessages((prev) => [...prev, userMessage, lotusMessage])
  }

  function handleApplyRecommendation(rec: RecommendedRoutine) {
    onSaveWorkout(currentDayKey, rec.title, rec.exercises, 'merge')
    setAppliedIds((prev) => ({ ...prev, [rec.id]: currentDayLabel }))
  }

  async function handleLogAction(messageId: string, action: Extract<CoachAction, { kind: 'saved' }>) {
    if (loggedIds[messageId] === 'pending' || loggedIds[messageId] === 'done') return
    setLoggedIds((prev) => ({ ...prev, [messageId]: 'pending' }))
    try {
      const entries = action.exercises.map((ex) => ({
        name: ex.name,
        note: ex.prescription ?? '',
        sets: Array.from({ length: Math.max(1, ex.sets) }, () => ({
          kg: ex.kg > 0 ? ex.kg : null,
          reps: ex.reps || '1',
        })),
      }))
      const result = await logWorkout({
        date: action.dayKey,
        title: action.title,
        exercises: entries,
      })
      if ('error' in result) {
        if (result.signIn) {
          window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
        }
        setLoggedIds((prev) => ({ ...prev, [messageId]: result.error }))
      } else {
        setLoggedIds((prev) => ({ ...prev, [messageId]: 'done' }))
      }
    } catch {
      setLoggedIds((prev) => ({ ...prev, [messageId]: 'Saved to routine; sign in to sync history.' }))
    }
  }

  function toggleVoice() {
    if (listening) {
      recognitionRef.current?.stop()
      setListening(false)
      return
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    const SpeechCtor = win.SpeechRecognition ?? win.webkitSpeechRecognition
    if (!SpeechCtor) {
      setVoiceNote('Voice dictation is not supported in this browser — type your workout below.')
      inputRef.current?.focus()
      return
    }
    const rec = new SpeechCtor()
    rec.lang = 'en-US'
    rec.interimResults = false
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? ''
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript))
        inputRef.current?.focus()
      }
    }
    rec.onerror = () => {
      setListening(false)
      setVoiceNote('Could not capture audio. Try typing your workout instead.')
    }
    rec.onend = () => setListening(false)
    recognitionRef.current = rec
    setVoiceNote('')
    setListening(true)
    rec.start()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center justify-center gap-2.5 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div className="grid size-8 shrink-0 place-items-center rounded-full border border-[#f3efce30] bg-[#242e1e]">
          <Image width={32} height={22} src="/intro/lotus.webp" alt="" className="lotus-glow h-4 w-6 object-contain" />
        </div>
        <h1 ref={heading} tabIndex={-1} className="text-base leading-tight font-extrabold tracking-tight text-cream">
          Lotus
        </h1>
      </header>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-y-contain px-4 pb-4 [scrollbar-width:none]">
        {messages.length === 0 && (
          <div className="flex min-h-full flex-col justify-end gap-3.5 pb-2">
            <div className="px-2 text-center">
              <p className="text-lg font-extrabold tracking-tight text-cream">How can I help today?</p>
              <p className="mt-1 text-xs leading-relaxed text-[#cfd7be]">
                Tell me what you trained, attach a photo or file with +, or ask for your {currentDayLabel} routine.
              </p>
            </div>
            {liveRecommendations[0] && (
              <button
                type="button"
                onClick={() => handleApplyRecommendation(liveRecommendations[0])}
                className={`${focus} ${cardSurface} w-full p-3.5 text-left hover:bg-[#2c3824]`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-lime">Recommended for {currentDayLabel}</span>
                  <span className="text-xs font-bold text-cream">
                    {appliedIds[liveRecommendations[0].id] ? 'Saved' : '+ Add'}
                  </span>
                </div>
                <p className="mt-1 text-sm font-extrabold text-cream">{liveRecommendations[0].title}</p>
                <p className="mt-0.5 text-xs text-[#cfd7be]">{liveRecommendations[0].reason}</p>
              </button>
            )}
            <div className="grid gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendPrompt(prompt)}
                  className={`${focus} w-full rounded-2xl border border-[#f3efce30] bg-[#202919]/90 px-3.5 py-2.5 text-left text-xs font-semibold text-cream hover:bg-[#2e3a25]`}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div key={msg.id} className={msg.role === 'user' ? 'flex justify-end' : 'space-y-2.5'}>
            {msg.role === 'user' ? (
              <div className="max-w-[85%] space-y-2 rounded-2xl rounded-br-sm border border-[#dafda445] bg-[#344623] px-3.5 py-2.5 text-sm font-medium text-cream">
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {msg.attachments.map((att) =>
                      att.previewUrl ? (
                        <Image
                          key={att.id}
                          unoptimized
                          src={att.previewUrl}
                          alt={att.name}
                          width={140}
                          height={100}
                          className="h-24 w-32 rounded-xl border border-white/15 object-cover"
                        />
                      ) : (
                        <span key={att.id} className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#232f18] px-2.5 py-1 text-xs font-semibold text-lime">
                          {att.name} · {att.sizeLabel}
                        </span>
                      ),
                    )}
                  </div>
                )}
                <p>{msg.text}</p>
              </div>
            ) : (
              <>
                <div className={`${cardSurface} max-w-[95%] rounded-tl-sm px-3.5 py-3 text-sm leading-relaxed text-cream`}>
                  <p className="mb-1 text-xs font-extrabold text-lime">Lotus</p>
                  <p>{msg.text}</p>
                </div>

                {msg.action?.kind === 'saved' && (
                  <div className="rounded-2xl border border-[#b7d57d80] bg-[#28361f] p-3.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-extrabold text-lime">Updated {msg.action.dayLabel} routine</p>
                      <span className="rounded-full bg-[#3a4f29] px-2.5 py-0.5 text-xs font-bold text-cream">
                        {msg.action.title}
                      </span>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-[#e1e7d2]">
                      {msg.action.exercises.map((ex, i) => (
                        <li key={`${ex.name}-${i}`} className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-cream">{ex.name}</span>
                          <span>
                            {ex.sets}×{ex.reps || 'timed'}
                            {ex.kg > 0 ? ` · ${ex.kg}kg` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleLogAction(msg.id, msg.action as Extract<CoachAction, { kind: 'saved' }>)}
                        disabled={loggedIds[msg.id] === 'pending' || loggedIds[msg.id] === 'done'}
                        className={`${focus} min-h-9 rounded-xl bg-[#c9eb7d] px-3 text-xs font-extrabold text-[#19220f] hover:bg-lime disabled:opacity-75`}
                      >
                        {loggedIds[msg.id] === 'pending'
                          ? 'Logging…'
                          : loggedIds[msg.id] === 'done'
                            ? 'Logged to history'
                            : 'Log to workout history'}
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className={`${focus} min-h-9 rounded-xl border border-[#f3efce35] px-3 text-xs font-bold text-cream hover:bg-[#344623]`}
                      >
                        Open {msg.action.dayLabel} plan
                      </button>
                    </div>
                    {loggedIds[msg.id] && loggedIds[msg.id] !== 'pending' && loggedIds[msg.id] !== 'done' && (
                      <p className="mt-2 text-xs text-[#ffe2cb]">{loggedIds[msg.id]}</p>
                    )}
                  </div>
                )}

                {msg.recommendations && msg.recommendations.length > 0 && (
                  <div className="grid gap-2">
                    {msg.recommendations.map((rec) => (
                      <article key={`${msg.id}-${rec.id}`} className={`${cardSurface} p-3`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h2 className="text-sm font-extrabold text-cream">{rec.title}</h2>
                            <p className="text-xs text-[#cfd7be]">{rec.subtitle}</p>
                          </div>
                        </div>
                        <p className="mt-1.5 text-xs leading-snug text-[#dfe6cf]">{rec.reason}</p>
                        <p className="mt-1.5 truncate text-xs text-[#b8c4a2]">
                          {rec.exercises.map((e) => e.name).join(' · ')}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleApplyRecommendation(rec)}
                          className={`${focus} mt-2.5 min-h-9 w-full rounded-xl bg-[#c9eb7d] px-3 text-xs font-extrabold text-[#19220f] hover:bg-lime`}
                        >
                          {appliedIds[rec.id] ? `Saved to ${appliedIds[rec.id]} routine` : `Add to ${currentDayLabel} routine`}
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        ))}
        <div ref={threadEnd} />
      </div>

      <div className="relative shrink-0 px-3 pt-2 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(event) => {
            void handleFilesSelected(event.currentTarget.files, 'photo')
            event.currentTarget.value = ''
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,.csv,.json,.md,.doc,.docx,image/*"
          multiple
          className="hidden"
          onChange={(event) => {
            void handleFilesSelected(event.currentTarget.files, 'file')
            event.currentTarget.value = ''
          }}
        />

        {menuOpen && (
          <div className={`${cardSurface} mb-2.5 grid gap-1 p-2`}>
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className={`${focus} min-h-10 rounded-xl px-3 text-left text-xs font-bold text-cream hover:bg-[#324028]`}
            >
              Add photo from device
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`${focus} min-h-10 rounded-xl px-3 text-left text-xs font-bold text-cream hover:bg-[#324028]`}
            >
              Add file from device
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([])
                  setMenuOpen(false)
                }}
                className={`${focus} min-h-10 rounded-xl px-3 text-left text-xs font-semibold text-[#ffe2cb] hover:bg-[#324028]`}
              >
                Clear conversation
              </button>
            )}
          </div>
        )}

        {pendingFiles.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2 px-1">
            {pendingFiles.map((file) => (
              <div key={file.id} className="flex items-center gap-2 rounded-xl border border-[#dafda445] bg-[#242e1e] px-2.5 py-1.5 text-xs text-cream">
                {file.previewUrl && (
                  <Image unoptimized src={file.previewUrl} alt="" width={28} height={28} className="size-7 rounded-md object-cover" />
                )}
                <span className="max-w-36 truncate font-semibold">{file.name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setPendingFiles((prev) => prev.filter((item) => item.id !== file.id))}
                  className={`${focus} grid size-6 place-items-center rounded-full text-cream/80 hover:bg-white/10`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        {voiceNote && <p className="mb-2 px-2 text-xs text-[#dfe6cf]">{voiceNote}</p>}
        {listening && <p className="mb-2 px-2 text-xs font-semibold text-lime">Listening… tell Lotus what you trained</p>}

        <form
          onSubmit={(event) => {
            event.preventDefault()
            sendPrompt(input)
          }}
          className="flex items-center gap-2.5"
        >
          <div className={`${pillSurface} flex min-h-13 min-w-0 flex-1 items-center gap-2 rounded-full px-2.5`}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label="Add photos or files"
              aria-expanded={menuOpen}
              className={`${focus} grid size-9 shrink-0 place-items-center rounded-full text-cream/90 hover:bg-white/10`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>

            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(event) => setInput(event.currentTarget.value)}
              placeholder="Ask Lotus"
              aria-label="Ask Lotus"
              className="min-w-0 flex-1 bg-transparent py-2 text-sm text-cream placeholder:text-[#b7c0ab] focus:outline-none"
            />

            <button
              type="button"
              onClick={toggleVoice}
              aria-label={listening ? 'Stop voice input' : 'Speak to Lotus'}
              className={`${focus} grid size-9 shrink-0 place-items-center rounded-full transition ${listening ? 'bg-lime text-[#19220f]' : 'text-cream/90 hover:bg-white/10'}`}
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
            </button>

            {input.trim() || pendingFiles.length > 0 ? (
              <button
                type="submit"
                aria-label="Send message to Lotus"
                className={`${focus} grid size-9 shrink-0 place-items-center rounded-full bg-lime text-[#19220f] hover:bg-[#e5ffbc]`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 19V5m-6 6 6-6 6 6" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleVoice}
                aria-label="Start voice conversation with Lotus"
                className={`${focus} grid size-9 shrink-0 place-items-center rounded-full text-cream/90 hover:bg-white/10`}
              >
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                  <path d="M4 12v0M8 8v8M12 5v14M16 8v8M20 12v0" />
                </svg>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={`Close Lotus and return to ${currentDayLabel} workout`}
            className={`${focus} ${pillSurface} grid size-13 shrink-0 place-items-center rounded-full text-cream hover:border-lime/40`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="m7 7 10 10M17 7 7 17" />
            </svg>
          </button>
        </form>
      </div>
    </div>
  )
}
