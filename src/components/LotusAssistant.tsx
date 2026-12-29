'use client'

import Image from 'next/image'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { logWorkout } from '@/app/(frontend)/workout-actions'
import type {
  CoachAction,
  CoachExercise,
  CoachReply,
  RecommendedRoutine,
  SavedDaySummary,
} from '@/lib/lotus-coach'
import { lotusReply } from '@/app/(frontend)/lotus-actions'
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
  /** Lotus proposes changes; nothing is saved until the user confirms. */
  actionStatus?: 'confirmed' | 'dismissed'
  recommendations?: RecommendedRoutine[]
}

type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

const STORAGE_KEY = 'lotus-ai-chat-v2'
const SAYS_YES = /^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|correct|right|confirm(?:ed)?|save(?: it)?|do it|that'?s right)\b/i
const SAYS_NO = /^(?:no|nope|nah|wrong|not right|cancel|don'?t)\b/i
const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime'
const pillSurface = 'border border-white/15 bg-[linear-gradient(180deg,#232920f0,#121611f7)] shadow-[inset_0_1px_1px_#ffffff24,0_10px_28px_#00000085] backdrop-blur-xl'
const cardSurface = 'rounded-2xl border border-[#f3efce35] bg-[#222b1ce6] shadow-[inset_0_1px_0_#ffffff12]'

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function LotusPromptLauncher({ onOpen, className = '' }: { onOpen: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open Lotus AI personal assistant"
      className={`${focus} ${pillSurface} flex min-h-13 w-full items-center gap-3 rounded-full px-4 text-left text-cream transition hover:border-lime/40 ${className}`}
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
  onOpenPlan = onClose,
  inline = false,
}: {
  heading?: RefObject<HTMLHeadingElement | null>
  catalog: CoachExercise[]
  currentDayKey: string
  currentDayLabel: string
  weekDays: { key: string; label: string }[]
  weekPlans: SavedDaySummary[]
  onSaveWorkout: (dayKey: string, title: string, exercises: CoachExercise[], mode: 'merge' | 'replace') => void
  onRemoveExercise: (dayKey: string, exerciseName: string) => void
  onClose?: () => void
  onOpenPlan?: () => void
  /** Renders as an embedded card (Home) instead of the full-screen planner overlay. */
  inline?: boolean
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
  const [appliedIds, setAppliedIds] = useState<Record<string, string>>({})
  const [loggedIds, setLoggedIds] = useState<Record<string, 'pending' | 'done' | string>>({})
  const [voiceChat, setVoiceChat] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [heard, setHeard] = useState('')
  const [voiceError, setVoiceError] = useState('')
  // 'ask' shows Lotus's own explanation before the browser's microphone prompt appears.
  const [micAccess, setMicAccess] = useState<'unknown' | 'ask' | 'requesting' | 'granted' | 'denied'>('unknown')
  const micButton = useRef<HTMLButtonElement>(null)
  const voiceChatRef = useRef(false)
  const sendRef = useRef<(text: string) => Promise<void>>(async () => {})
  const thread = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)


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
    // Scroll only the thread, so an embedded chat never drags the surrounding page.
    const el = thread.current
    el?.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages.length])

  useEffect(() => {
    return () => {
      voiceChatRef.current = false
      recognitionRef.current?.stop()
      if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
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
    inputRef.current?.focus({ preventScroll: true })
  }

  async function sendPrompt(rawText: string) {
    const text = rawText.trim()
    const attached = pendingFiles
    if (!text && !attached.length) return
    setMenuOpen(false)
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
    setMessages((prev) => [...prev, userMessage])

    // A spoken or typed yes/no answers Lotus's latest pending confirmation.
    const pending = [...messages].reverse().find((msg) => msg.role === 'lotus')
    if (!attached.length && pending?.action && !pending.actionStatus && (SAYS_YES.test(text) || SAYS_NO.test(text))) {
      answerAction(pending, SAYS_YES.test(text))
      return
    }

    let reply: CoachReply
    try {
      reply = await lotusReply({
        input: combinedText,
        currentDayKey,
        weekDays,
        weekPlans,
      })
    } catch {
      reply = { text: 'Lotus could not respond just now. Please try again.', recommendations: [] }
    }

    let replyText = reply.text
    if (attached.length && !reply.action) {
      const names = attached.map((f) => f.name).join(', ')
      const hasPhoto = attached.some((f) => f.kind === 'photo')
      replyText = hasPhoto
        ? `Got your ${attached.length === 1 ? 'photo' : 'attachments'} (${names}). Tell me the exercises or weights from it and I will save them straight into your ${currentDayLabel} routine.`
        : `Got your ${attached.length === 1 ? 'file' : 'files'} (${names}). ${reply.text}`
    }

    const lotusMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'lotus',
      text: replyText,
      action: reply.action,
      recommendations: reply.recommendations,
    }
    setMessages((prev) => [...prev, lotusMessage])
    if (voiceChatRef.current) speak(replyText)
  }
  sendRef.current = sendPrompt

  function setActionStatus(id: string, actionStatus: 'confirmed' | 'dismissed') {
    setMessages((prev) => prev.map((msg) => (msg.id === id ? { ...msg, actionStatus } : msg)))
  }

  function resolveAction(msg: ChatMessage) {
    const action = msg.action
    if (!action || msg.actionStatus) return 'That change is already handled.'
    setActionStatus(msg.id, 'confirmed')
    if (action.kind === 'saved') {
      onSaveWorkout(action.dayKey, action.title, action.exercises, 'merge')
      return `Saved to your ${action.dayLabel} routine.`
    }
    onRemoveExercise(action.dayKey, action.exerciseName)
    return `Removed ${action.exerciseName} from your ${action.dayLabel} routine.`
  }

  function answerAction(msg: ChatMessage, confirmed: boolean) {
    const replyText = confirmed ? resolveAction(msg) : dismissAction(msg)
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'lotus', text: replyText }])
    if (voiceChatRef.current) speak(replyText)
  }

  function dismissAction(msg: ChatMessage) {
    setActionStatus(msg.id, 'dismissed')
    inputRef.current?.focus({ preventScroll: true })
    return msg.action?.kind === 'removed'
      ? `Okay, I kept ${msg.action.exerciseName}.`
      : 'Okay, nothing saved. Tell me the exact exercises with sets, reps, and weight, and I\'ll find them.'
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

  function speechCtor() {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    return win.SpeechRecognition ?? win.webkitSpeechRecognition
  }

  // Voice chat: capture speech (live transcript), send it to Lotus, speak the reply, then listen again.
  // Embedded previews (like the Figma Make preview) can forbid the microphone for the whole frame.
  function micBlockedByFrame() {
    if (window.top === window) return false
    const policy = (document as Document & {
      permissionsPolicy?: { allowsFeature: (feature: string) => boolean }
      featurePolicy?: { allowsFeature: (feature: string) => boolean }
    })
    return (policy.permissionsPolicy ?? policy.featurePolicy)?.allowsFeature('microphone') === false
  }

  function listen() {
    const SpeechCtor = speechCtor()
    if (!SpeechCtor) {
      setVoiceError('Voice is not supported in this browser. Try Chrome, Edge, or Safari — or type to Lotus.')
      return
    }
    if (micBlockedByFrame()) {
      setVoiceError('The microphone isn’t available here. You can type to Lotus instead.')
      return
    }
    window.speechSynthesis?.cancel()
    setSpeaking(false)
    let finalText = ''
    const rec = new SpeechCtor()
    rec.lang = 'en-US'
    rec.interimResults = true
    rec.onresult = (event) => {
      let final = ''
      let interim = ''
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i]
        const piece = result[0]?.transcript ?? ''
        if (result.isFinal) final += piece
        else interim += piece
      }
      finalText = final
      setHeard(`${final}${interim}`.trim())
    }
    rec.onerror = (event) => {
      if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
        setVoiceError('Microphone access is blocked. Allow the microphone for this site, then tap the orb.')
      } else if (event?.error !== 'no-speech' && event?.error !== 'aborted') {
        setVoiceError('I could not capture audio. Tap the orb to try again.')
      }
    }
    rec.onend = () => {
      setListening(false)
      const text = finalText.trim()
      if (text && voiceChatRef.current) {
        setThinking(true)
        void sendRef.current(text).finally(() => setThinking(false))
      }
    }
    recognitionRef.current = rec
    setVoiceError('')
    setHeard('')
    setListening(true)
    try {
      rec.start()
    } catch {
      setListening(false)
    }
  }

  function speak(text: string) {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      if (voiceChatRef.current) listen()
      return
    }
    synth.cancel()
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 600))
    utterance.lang = 'en-US'
    utterance.rate = 1.02
    utterance.onend = () => {
      setSpeaking(false)
      if (voiceChatRef.current) listen()
    }
    utterance.onerror = () => setSpeaking(false)
    setSpeaking(true)
    synth.speak(utterance)
  }

  function openVoiceChat() {
    setMenuOpen(false)
    voiceChatRef.current = true
    setVoiceChat(true)
    setVoiceError('')
    if (micAccess === 'granted') {
      startConversation()
      return
    }
    setMicAccess('ask')
    // Skip Lotus's ask screen only when the browser already reports permission as granted.
    navigator.permissions?.query({ name: 'microphone' as PermissionName })
      .then((status) => {
        if (status.state === 'granted' && voiceChatRef.current) {
          setMicAccess('granted')
          startConversation()
        } else if (status.state === 'denied') {
          setMicAccess('denied')
        }
      })
      .catch(() => {})
  }

  function startConversation() {
    // Speaking the greeting also unlocks audio output; listening starts when it finishes.
    speak('Hi, I’m Lotus. I’m listening.')
  }

  async function requestMicrophone() {
    if (micBlockedByFrame() || !navigator.mediaDevices?.getUserMedia) {
      setVoiceError('The microphone isn’t available here. You can type to Lotus instead.')
      return
    }
    setMicAccess('requesting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((track) => track.stop())
      setMicAccess('granted')
      if (voiceChatRef.current) startConversation()
    } catch (error) {
      const name = error instanceof DOMException ? error.name : ''
      if (name === 'NotAllowedError' || name === 'SecurityError') setMicAccess('denied')
      else {
        setMicAccess('ask')
        setVoiceError('No microphone was found. Connect one, then try again.')
      }
    }
  }

  function stopVoiceChat() {
    voiceChatRef.current = false
    setVoiceChat(false)
    setSpeaking(false)
    setListening(false)
    setThinking(false)
    setHeard('')
    setVoiceError('')
    recognitionRef.current?.stop()
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel()
    requestAnimationFrame(() => micButton.current?.focus({ preventScroll: true }))
  }

  function tapOrb() {
    if (micAccess !== 'granted') return
    if (listening) recognitionRef.current?.stop()
    else if (!thinking) listen() // also interrupts Lotus while it speaks
  }

  useEffect(() => {
    if (!voiceChat) return
    const root = document.getElementById('root')
    if (root) root.inert = true
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') stopVoiceChat() }
    window.addEventListener('keydown', onKey)
    return () => {
      if (root) root.inert = false
      window.removeEventListener('keydown', onKey)
    }
  })

  const latestLotus = [...messages].reverse().find((msg) => msg.role === 'lotus')
  const needsMic = micAccess !== 'granted'
  const voiceStatus = micAccess === 'denied' ? 'Microphone is off' : needsMic ? 'Allow microphone' : voiceError ? 'Voice paused' : speaking ? 'Lotus is speaking…' : thinking ? 'Thinking…' : listening ? 'Listening…' : 'Tap the orb to talk'
  const voiceText = micAccess === 'denied'
    ? 'Lotus can’t hear you because microphone access is blocked. Turn on the microphone for this site in your browser settings, then tap Try again.'
    : needsMic
      ? voiceError || 'Lotus needs your microphone to hear you. It only listens while voice chat is open, and you can stop anytime.'
      : voiceError || (listening && heard ? `“${heard}”` : heard && thinking ? `“${heard}”` : latestLotus?.text ?? 'Tell me what you trained, or ask me anything about your workouts.')

  return (
    <div className={inline ? `flex min-h-64 flex-col md:flex-1 ${menuOpen || pendingFiles.length ? 'max-h-[max(32rem,70dvh)]' : 'max-h-[clamp(23rem,54dvh,30rem)] md:max-h-[clamp(23rem,60dvh,40rem)]'}` : 'mx-auto flex min-h-64 w-full max-w-reading flex-1 flex-col'}>
      {inline ? (
        <header className="flex shrink-0 items-center gap-2.5 pb-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-full border border-[#f3efce30] bg-[#242e1e]">
            <Image unoptimized width={32} height={22} src="/intro/lotus.svg" alt="" className="lotus-glow h-4 w-6 object-contain" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg leading-tight font-extrabold tracking-tight text-cream">Lotus ai</h2>
            <p className="text-xs text-[#cfd7be]">Chat or talk with your coach</p>
          </div>
        </header>
      ) : (
        <header className="flex shrink-0 items-center justify-center gap-2.5 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
          <div className="grid size-8 shrink-0 place-items-center rounded-full border border-[#f3efce30] bg-[#242e1e]">
            <Image unoptimized width={32} height={22} src="/intro/lotus.svg" alt="" className="lotus-glow h-4 w-6 object-contain" />
          </div>
          <h1 ref={heading} tabIndex={-1} className="text-base leading-tight font-extrabold tracking-tight text-cream">
            Lotus
          </h1>
        </header>
      )}

      <div ref={thread} className={`min-h-24 flex-1 space-y-4 overflow-y-auto overscroll-y-contain pb-4 [scrollbar-width:none] ${inline ? '' : 'px-4'}`}>
        {messages.length === 0 && (
          <div className="flex min-h-full flex-col justify-end gap-3.5 pb-2">
            <div className="px-2 text-center">
              <p className="text-lg font-extrabold tracking-tight text-cream">How can I help today?</p>
              <p className="mt-1 text-xs leading-relaxed text-[#cfd7be]">
                Tell me what you trained, attach a photo or file with +, or ask for your {currentDayLabel} routine.
              </p>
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
                      <p className="font-extrabold text-lime">{msg.actionStatus === 'confirmed' ? `Saved to ${msg.action.dayLabel} routine` : msg.actionStatus === 'dismissed' ? 'Not saved' : `Save to ${msg.action.dayLabel} routine?`}</p>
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
                    {!msg.actionStatus && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={() => answerAction(msg, true)} className={`${focus} min-h-9 rounded-xl bg-[#c9eb7d] px-3 text-xs font-extrabold text-[#19220f] hover:bg-lime`}>
                          Save
                        </button>
                        <button type="button" onClick={() => answerAction(msg, false)} className={`${focus} min-h-9 rounded-xl border border-[#f3efce35] px-3 text-xs font-bold text-cream hover:bg-[#344623]`}>
                          Not right
                        </button>
                      </div>
                    )}
                    {msg.actionStatus === 'confirmed' && <div className="mt-3 flex flex-wrap gap-2">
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
                      {onOpenPlan && <button
                        type="button"
                        onClick={onOpenPlan}
                        className={`${focus} min-h-9 rounded-xl border border-[#f3efce35] px-3 text-xs font-bold text-cream hover:bg-[#344623]`}
                      >
                        Open {msg.action.dayLabel} plan
                      </button>}
                    </div>}
                    {loggedIds[msg.id] && loggedIds[msg.id] !== 'pending' && loggedIds[msg.id] !== 'done' && (
                      <p className="mt-2 text-xs text-[#ffe2cb]">{loggedIds[msg.id]}</p>
                    )}
                  </div>
                )}

                {msg.action?.kind === 'removed' && (
                  <div className="rounded-2xl border border-[#b7d57d80] bg-[#28361f] p-3.5 text-sm">
                    <p className="font-extrabold text-lime">
                      {msg.actionStatus === 'confirmed' ? `Removed ${msg.action.exerciseName}` : msg.actionStatus === 'dismissed' ? `Kept ${msg.action.exerciseName}` : `Remove ${msg.action.exerciseName}?`}
                    </p>
                    {!msg.actionStatus && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" onClick={() => answerAction(msg, true)} className={`${focus} min-h-9 rounded-xl bg-[#c9eb7d] px-3 text-xs font-extrabold text-[#19220f] hover:bg-lime`}>
                          Remove
                        </button>
                        <button type="button" onClick={() => answerAction(msg, false)} className={`${focus} min-h-9 rounded-xl border border-[#f3efce35] px-3 text-xs font-bold text-cream hover:bg-[#344623]`}>
                          Keep it
                        </button>
                      </div>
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
      </div>

      <div className={`relative shrink-0 pt-2 ${inline ? '' : 'px-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]'}`}>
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
          <div className={`${cardSurface} mb-2.5 grid max-h-36 gap-1 overflow-y-auto p-2`}>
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
          <div className="mb-2 flex max-h-24 flex-wrap gap-2 overflow-y-auto px-1">
            {pendingFiles.map((file) => (
              <div key={file.id} className="flex items-center gap-2 rounded-xl border border-[#dafda445] bg-[#242e1e] px-2.5 py-1.5 text-xs text-cream">
                {file.previewUrl && (
                  <Image unoptimized src={file.previewUrl} alt="" width={28} height={28} className="size-7 rounded-md object-cover" />
                )}
                <span className="max-w-[min(36vw,9rem)] truncate font-semibold">{file.name}</span>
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

        <form
          onSubmit={(event) => {
            event.preventDefault()
            sendPrompt(input)
          }}
          className="flex items-center gap-1 sm:gap-2.5"
        >
          <div className={`${pillSurface} flex min-h-13 min-w-0 flex-1 items-center gap-1 rounded-full px-1 min-[390px]:gap-2 min-[390px]:px-2.5`}>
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
              className="min-w-0 flex-1 scroll-my-5 bg-transparent py-2 text-base text-cream placeholder:text-[#b7c0ab] focus:outline-none"
            />

            <button
              type="button"
              ref={micButton}
              onClick={openVoiceChat}
              aria-label="Talk to Lotus"
              aria-haspopup="dialog"
              className={`${focus} grid size-9 shrink-0 place-items-center rounded-full text-cream/90 transition hover:bg-white/10`}
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
            </button>

            {(input.trim() || pendingFiles.length > 0) && (
              <button
                type="submit"
                aria-label="Send message to Lotus"
                className={`${focus} grid size-9 shrink-0 place-items-center rounded-full bg-lime text-[#19220f] hover:bg-[#e5ffbc]`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 19V5m-6 6 6-6 6 6" />
                </svg>
              </button>
            )}
          </div>

          {onClose && <button
            type="button"
            onClick={onClose}
            aria-label={`Close Lotus and return to ${currentDayLabel} workout`}
            className={`${focus} ${pillSurface} grid size-13 shrink-0 place-items-center rounded-full text-cream hover:border-lime/40`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="m7 7 10 10M17 7 7 17" />
            </svg>
          </button>}
        </form>
      </div>
      {voiceChat && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Voice chat with Lotus"
          className="fixed inset-0 z-[200] flex flex-col items-center overflow-y-auto overscroll-contain wrap-anywhere [&>*]:min-w-0 [&>*]:shrink-0 bg-[radial-gradient(circle_at_50%_36%,#2f4020_0%,#141b11_55%,#0b0f09_100%)] px-[max(1.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-cream motion-safe:animate-[voice-in_320ms_ease-out]"
        >
          <div className="flex w-full max-w-reading items-center justify-between">
            <p className="text-sm font-bold tracking-wide text-[#e4e5d1]">Lotus voice</p>
            <button
              type="button"
              onClick={stopVoiceChat}
              aria-label="End voice chat"
              className="grid size-11 place-items-center rounded-full border border-[#f3efce30] bg-[#242e1e] text-cream hover:bg-[#344623] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="m7 7 10 10M17 7 7 17" /></svg>
            </button>
          </div>

          <button
            type="button"
            autoFocus={!needsMic}
            disabled={needsMic}
            onClick={tapOrb}
            aria-label={listening ? 'Stop listening and send' : 'Tap to talk to Lotus'}
            className="mt-[5dvh] grid size-[min(72vw,42dvh,24rem)] grid-cols-1 grid-rows-1 max-w-full shrink-0 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime"
          >
            <video
              src="/lotus/voice-orb.mp4"
              poster="/lotus/voice-orb-poster.webp"
              autoPlay
              loop
              muted
              playsInline
              aria-hidden="true"
              className={`pointer-events-none size-full min-h-0 min-w-0 rounded-full object-cover mix-blend-screen transition-[opacity,scale] duration-500 ${
                speaking
                  ? 'motion-safe:animate-[orb-speak_0.9s_ease-in-out_infinite]'
                  : listening
                    ? 'motion-safe:animate-[orb-listen_2.2s_ease-in-out_infinite]'
                    : thinking
                      ? 'scale-90 opacity-80'
                      : 'scale-[.82] opacity-60'
              }`}
            />
          </button>

          <p role="status" aria-live="polite" className="mt-6 max-w-full text-center text-xl font-extrabold wrap-anywhere tracking-tight">{voiceStatus}</p>
          <p className="mt-2 min-h-[3lh] w-full max-w-lg wrap-anywhere text-center text-sm leading-relaxed text-[#cfd7be]">{voiceText}</p>

          {needsMic && (
            <button
              type="button"
              autoFocus
              disabled={micAccess === 'requesting'}
              onClick={() => { if (micAccess === 'denied') setMicAccess('ask'); void requestMicrophone() }}
              className="mt-5 min-h-12 max-w-full rounded-full bg-[#c9eb7d] px-6 text-sm font-extrabold text-[#19220f] hover:bg-lime disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
            >
              {micAccess === 'requesting' ? 'Waiting for permission…' : micAccess === 'denied' ? 'Try again' : 'Allow microphone'}
            </button>
          )}

          {latestLotus?.action && !latestLotus.actionStatus && !listening && (
            <div className="mt-4 flex max-w-full flex-wrap justify-center gap-2">
              <button type="button" onClick={() => answerAction(latestLotus, true)} className="min-h-11 rounded-full bg-[#c9eb7d] px-5 text-sm font-extrabold text-[#19220f] hover:bg-lime focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime">
                {latestLotus.action.kind === 'removed' ? 'Remove' : 'Save'}
              </button>
              <button type="button" onClick={() => answerAction(latestLotus, false)} className="min-h-11 rounded-full border border-[#f3efce35] px-5 text-sm font-bold text-cream hover:bg-[#344623] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime">
                {latestLotus.action.kind === 'removed' ? 'Keep it' : 'Not right'}
              </button>
            </div>
          )}

          <p className="mt-auto w-full max-w-lg pt-8 text-center text-xs text-[#b8c4a2]">
            Tap the orb to talk or interrupt · say “yes” or “no” to confirm changes
          </p>
        </div>,
        document.body,
      )}
    </div>
  )
}
