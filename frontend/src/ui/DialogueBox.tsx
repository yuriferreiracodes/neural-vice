import { useEffect, useRef, useState, type FormEvent } from 'react'
import { lastMessage, MAX_MESSAGE_LENGTH, useDialogueStore } from '../dialogue/dialogueStore'
import type { ChatMessage, Speaker, VoiceReply } from '../dialogue/types'
import { endDialogue } from '../game/session'
import { INTERACTION, PLAYER } from '../game/config'
import { NPCS, npcById } from '../game/npc/registry'
import { useT } from '../i18n'
import { useSettingsStore } from '../state/settingsStore'
import { listen, speechRecognitionSupported, type ListenError } from '../voice/speechRecognition'
import { playNpcLine, startNpcLine, stopNpcVoice } from '../voice/npcVoice'
import { MicIcon } from './TitleScreen'

/** Earlier lines kept visible above the current one, like subtitles scrolling up. */
const LOG_LINES = 3

/** Reveals the NPC's line character by character; mirrors "still typing" into the store (drives lip flap). */
function useTypewriter(message: ChatMessage | null) {
  const animate = message?.speaker === 'npc'
  const text = message?.text ?? ''
  const [count, setCount] = useState(0)
  const setTyping = useDialogueStore((s) => s.setTyping)
  const shown = animate ? Math.min(count, text.length) : text.length
  const done = shown >= text.length

  useEffect(() => {
    setCount(0)
    if (!animate || !text) return
    const id = window.setInterval(() => setCount((c) => Math.min(c + 1, text.length)), INTERACTION.typewriterDelay * 1000)
    return () => window.clearInterval(id)
  }, [message?.id, animate, text])

  useEffect(() => {
    setTyping(!done)
  }, [done, setTyping])

  return { visible: text.slice(0, shown), done, finish: () => setCount(text.length) }
}

function Portrait({ src, speaker, name }: { src: string; speaker: Speaker; name: string }) {
  return (
    <div className={`dialogue-portrait is-${speaker}`}>
      <img src={src} alt={name} draggable={false} />
    </div>
  )
}

export function DialogueBox() {
  const t = useT()
  const d = useDialogueStore()
  const def = d.npcId ? npcById(d.npcId) : undefined
  const npcName = d.npc?.name ?? d.fallbackName
  const npcShortName = def?.shortName ?? npcName.split(' ').at(-1) ?? npcName
  const current = lastMessage(d)
  const { visible, done, finish } = useTypewriter(current)
  const [draft, setDraft] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const voice = useSettingsStore((s) => s.voiceChat) && speechRecognitionSupported()
  const [listening, setListening] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const stopListening = useRef<(() => void) | null>(null)
  const spoken = useRef(new Set<number>())

  // Who is on screen: the author of the latest line, or the NPC while connecting / before anyone spoke.
  const speaker: Speaker = current?.speaker ?? 'npc'
  const speakerName = speaker === 'player' ? PLAYER.name : npcName
  const portrait = speaker === 'player' ? PLAYER.portraitUrl : (def?.portraitUrl ?? '')
  const log = d.messages.slice(0, -1).slice(-LOG_LINES)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') endDialogue()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Keep the cursor in the text field when the conversation is typed. With voice chat
  // the field stays unfocused, so E is free for push-to-talk (click it to type).
  useEffect(() => {
    if (d.status === 'open' && !voice) input.current?.focus()
  }, [d.status, d.awaitingReply, voice])

  // Voice chat: replies are spoken as they stream in (see voiceReply). Other NPC lines,
  // such as a greeting, are spoken when they appear (the text still types out as usual).
  const isReply = d.messages.at(-2)?.speaker === 'player'
  useEffect(() => {
    if (!voice || !current || current.speaker !== 'npc' || current.id < 0 || isReply || spoken.current.has(current.id)) return
    spoken.current.add(current.id)
    setVoiceError(null)
    playNpcLine(current.id).catch((err) => {
      if (import.meta.env.DEV) console.warn('[voice] NPC line:', err)
      setVoiceError(t.dialogue.voiceErrors.npcVoice)
    })
  }, [voice, current, isReply])

  // A reply that failed is not stored: silence whatever of it was already spoken.
  useEffect(() => {
    if (d.error) stopNpcVoice()
  }, [d.error])

  /** Voice chat: speak the reply while it streams in. The line is claimed now, so leaving or
   *  talking again before its audio arrives (stopNpcVoice) keeps it silent. */
  const voiceReply = (): VoiceReply | undefined => {
    if (!voice) return undefined
    return {
      onAudio: startNpcLine(),
      onError: (code) => {
        if (import.meta.env.DEV) console.warn('[voice] NPC reply:', code)
        setVoiceError(t.dialogue.voiceErrors.npcVoice)
      },
    }
  }

  // Leaving the conversation silences the NPC and the microphone.
  useEffect(
    () => () => {
      stopNpcVoice()
      stopListening.current?.()
    },
    [],
  )

  // Push-to-talk: hold E (or the button) to record, release to send.
  const startTalking = () => {
    const st = useDialogueStore.getState()
    if (stopListening.current || st.status !== 'open' || st.awaitingReply) return
    stopNpcVoice() // don't talk over him, and don't let the mic hear him
    finish()
    setVoiceError(null)
    setDraft('')
    setListening(true)
    stopListening.current = listen({
      onInterim: (text) => setDraft(text),
      onFinal: (text) => {
        setDraft('')
        if (text) void useDialogueStore.getState().send(text, voiceReply())
      },
      onError: (error: ListenError) => setVoiceError(t.dialogue.voiceErrors[error]),
      onEnd: () => {
        setListening(false)
        stopListening.current = null
      },
    })
  }
  const stopTalking = () => stopListening.current?.()
  const talk = useRef({ startTalking, stopTalking })
  talk.current = { startTalking, stopTalking }

  useEffect(() => {
    if (!voice) return
    const typing = () => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement
    const down = (e: KeyboardEvent) => {
      // Repeats also skip the E press that opened the conversation if it is still held.
      if (e.code !== 'KeyE' || e.repeat || typing()) return
      e.preventDefault()
      talk.current.startTalking()
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'KeyE') talk.current.stopTalking()
    }
    const blur = () => talk.current.stopTalking() // switching windows mid-sentence sends it
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [voice])

  // A line that failed to send comes back to the field, ready to resend.
  useEffect(() => {
    if (!d.undelivered) return
    const text = useDialogueStore.getState().takeUndelivered()
    if (text) setDraft((current) => current || text)
  }, [d.undelivered])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) {
      if (!done) finish() // Enter on an empty field skips the typewriter
      return
    }
    if (d.awaitingReply) return
    finish()
    stopNpcVoice()
    void d.send(draft, voiceReply())
    setDraft('')
    if (voice) input.current?.blur() // hand E back to push-to-talk
  }

  return (
    <div className="dialogue" data-testid="dialogue" onMouseDown={(e) => !voice && e.target === e.currentTarget && input.current?.focus()}>
      {log.length > 0 && (
        <ol className="dialogue-log">
          {log.map((m) => (
            <li key={m.id} className={`is-${m.speaker}`}>
              <b>{m.speaker === 'player' ? PLAYER.name : npcShortName}:</b> {m.text}
            </li>
          ))}
        </ol>
      )}

      <div className={`dialogue-line is-${speaker}`} data-testid="dialogue-line" data-speaker={speaker}>
        <Portrait key={speaker} src={portrait} speaker={speaker} name={speakerName} />
        <div className="dialogue-body">
          <div className="dialogue-name" data-testid="dialogue-name">
            {speakerName}
            {speaker === 'npc' && d.npc?.role && <span className="dialogue-role">{d.npc.role}</span>}
          </div>
          <div className="dialogue-text" data-testid="dialogue-text">
            {d.status === 'connecting' && <span className="dialogue-dots" aria-label={t.dialogue.connecting} />}
            {d.status === 'error' && <span className="dialogue-error">{d.error}</span>}
            {d.status === 'open' && !current && (
              <span className="dialogue-hint">{voice ? t.dialogue.voiceHint(npcShortName) : t.dialogue.hint(npcShortName)}</span>
            )}
            {d.status === 'open' && current && visible}
          </div>
          {d.awaitingReply && current?.speaker === 'player' && (
            <div className="dialogue-thinking">
              {t.dialogue.thinking(npcShortName)} <span className="dialogue-dots" />
            </div>
          )}
          {voiceError && (
            <div className="dialogue-error small" role="status" data-testid="voice-error">
              {voiceError}
            </div>
          )}
          {d.status === 'open' && d.error && (
            <div className="dialogue-error small" role="alert" data-testid="dialogue-error">
              {d.error}
            </div>
          )}
        </div>
      </div>

      <form className={`dialogue-input ${listening ? 'is-listening' : ''}`} onSubmit={submit}>
        {voice && (
          <button
            type="button"
            className={`dialogue-mic ${listening ? 'is-on' : ''}`}
            data-testid="mic-button"
            aria-pressed={listening}
            disabled={d.status !== 'open' || (d.awaitingReply && !listening)}
            onPointerDown={(e) => {
              e.preventDefault() // keep focus where it is
              e.currentTarget.setPointerCapture(e.pointerId)
              startTalking()
            }}
            onPointerUp={stopTalking}
            onPointerCancel={stopTalking}
          >
            <MicIcon /> {listening ? t.dialogue.listening : t.dialogue.speak} <kbd>E</kbd>
          </button>
        )}
        <input
          ref={input}
          data-testid="dialogue-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={
            listening ? t.dialogue.listening : d.status !== 'open' ? '' : voice ? t.dialogue.voicePlaceholder : t.dialogue.placeholder(npcShortName)
          }
          disabled={d.status !== 'open'}
          readOnly={listening}
          autoComplete="off"
          spellCheck={false}
        />
        <button type="submit" disabled={d.status !== 'open' || d.awaitingReply || !draft.trim()}>
          {t.dialogue.send} <kbd>Enter</kbd>
        </button>
        <button type="button" className="dialogue-leave" onClick={() => endDialogue()}>
          {t.dialogue.leave} <kbd>Esc</kbd>
        </button>
      </form>
    </div>
  )
}

// Portraits are tiny; fetch them up front so the first line never shows an empty frame.
for (const src of [PLAYER.portraitUrl, ...NPCS.map((n) => n.portraitUrl)]) new Image().src = src
