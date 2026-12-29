import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import { Keyboard } from '@capacitor/keyboard'
import App from '../src/components/App'
import { NativeRecognition } from './speech.mjs'

if (Capacitor.getPlatform() === 'ios') {
  window.SpeechRecognition = NativeRecognition
  void Keyboard.setAccessoryBarVisible({ isVisible: false })
}
createRoot(document.getElementById('root')).render(<App />)
