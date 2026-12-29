import { createRoot } from 'react-dom/client'
import { Capacitor, SystemBars, SystemBarType } from '@capacitor/core'
import App from '../src/components/App'
import { NativeRecognition } from './speech.mjs'

if (Capacitor.getPlatform() === 'ios') {
  window.SpeechRecognition = NativeRecognition
  // The launch setting hides both bars. Restore only the bottom home indicator.
  void SystemBars.show({ bar: SystemBarType.NavigationBar })
}
createRoot(document.getElementById('root')).render(<App />)
