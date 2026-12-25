import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import App from '../src/components/App'
import { NativeRecognition } from './speech.mjs'

if (Capacitor.getPlatform() === 'ios') window.SpeechRecognition = NativeRecognition
createRoot(document.getElementById('root')).render(<App />)
