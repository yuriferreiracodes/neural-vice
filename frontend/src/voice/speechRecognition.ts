/**
 * The player's side of voice chat: the browser's own speech recognition
 * (Web Speech API; Chrome and Edge). Free, no key and no backend involved; it
 * only turns speech into text, which then goes through the normal chat flow.
 */
import { getLanguage } from '../i18n'

// Not in TypeScript's DOM lib yet: the small part of the API used here.
interface RecognitionResult {
  isFinal: boolean
  0: { transcript: string }
}
interface RecognitionEvent {
  resultIndex: number
  results: ArrayLike<RecognitionResult>
}
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: RecognitionEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecognitionCtor = new () => Recognition

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const speechRecognitionSupported = () => recognitionCtor() !== null

/** Why listening failed, grouped the way the player needs to hear it. */
export type ListenError = 'blocked' | 'no-speech' | 'no-microphone' | 'unavailable'

export interface ListenCallbacks {
  /** Live text while the player is speaking. */
  onInterim: (text: string) => void
  /** The whole utterance, once the player stops talking (may be empty). */
  onFinal: (text: string) => void
  onError: (error: ListenError) => void
  /** Always called last. */
  onEnd: () => void
}

/**
 * Push-to-talk: listens until the returned stop function is called (key or button
 * released), however long the player pauses in between.
 */
export function listen(cb: ListenCallbacks): () => void {
  const Ctor = recognitionCtor()
  if (!Ctor) {
    cb.onError('unavailable')
    cb.onEnd()
    return () => {}
  }
  const rec = new Ctor()
  rec.lang = getLanguage() === 'pt-BR' ? 'pt-BR' : 'en-US'
  rec.interimResults = true
  rec.continuous = true
  rec.maxAlternatives = 1
  let finalText = ''
  let interimText = ''
  let failed = false

  rec.onresult = (e) => {
    let interim = ''
    finalText = ''
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i]
      if (r.isFinal) finalText += r[0].transcript
      else interim += r[0].transcript
    }
    interimText = interim
    cb.onInterim((finalText + interim).trim())
  }
  rec.onerror = (e) => {
    if (e.error === 'aborted') return
    // A pause while the key is still held is not a failure when something was said.
    if (e.error === 'no-speech' && (finalText || interimText)) return
    failed = true
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') cb.onError('blocked')
    else if (e.error === 'no-speech') cb.onError('no-speech')
    else if (e.error === 'audio-capture') cb.onError('no-microphone')
    else cb.onError('unavailable')
  }
  rec.onend = () => {
    // Released mid-word: keep the words still marked interim.
    if (!failed) cb.onFinal(`${finalText} ${interimText}`.trim())
    cb.onEnd()
  }
  try {
    rec.start()
  } catch {
    cb.onError('unavailable')
    cb.onEnd()
  }
  return () => rec.stop()
}
