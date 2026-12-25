import { SpeechRecognition as speech } from '@capacitor-community/speech-recognition'

// Match the Web Speech interface consumed by LotusAssistant, including tap-to-finish.
export class NativeRecognition {
  handles = []
  ended = false
  active = false

  async start() {
    try {
      const permission = await speech.requestPermissions()
      if (this.ended) return
      if (permission.speechRecognition !== 'granted') return this.finish('not-allowed')
      const handles = await Promise.all([
        speech.addListener('partialResults', ({ matches }) => {
          if (this.ended || !matches?.[0]) return
          this.onresult?.({ results: [{ 0: { transcript: matches[0] }, isFinal: true }] })
        }),
        speech.addListener('listeningState', ({ status }) => {
          if (status === 'stopped') this.finish()
        }),
      ])
      if (this.ended) return Promise.all(handles.map(h => h.remove()))
      this.handles = handles
      this.active = true
      await speech.start({ language: this.lang, maxResults: 1, partialResults: true })
    } catch {
      this.finish('audio-capture')
    }
  }

  stop() {
    if (this.ended) return
    if (this.active) void speech.stop().catch(() => {})
    this.finish()
  }

  finish(error) {
    if (this.ended) return
    this.ended = true
    for (const handle of this.handles) void handle.remove()
    if (error) this.onerror?.({ error })
    this.onend?.()
  }
}
