import { useState } from 'react'
import { LoaderCircle, Mic, Square } from 'lucide-react'
import { Alert } from './FormControls'
import { callApi } from '../lib/api'
import { today } from '../lib/new-users'
import { useDictation } from '../lib/use-dictation'

/**
 * "Speak in Tamil" panel. Fills form boxes through onFill(fields); never saves.
 * `labels` maps field names to what the coach sees, and limits what may be filled.
 */
export default function VoiceFill({ example, labels, onFill, onBusy }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [filled, setFilled] = useState(null)
  const { supported, listening, problem, start, stop } = useDictation({ onText: setText, onDone: fill })

  function setWorking(value) {
    setBusy(value)
    onBusy?.(value)
  }

  async function fill(spoken) {
    if (!spoken.trim()) return
    setWorking(true)
    setError('')
    setFilled(null)
    try {
      const { fields } = await callApi('/api/voice-form', { method: 'POST', body: { text: spoken, today: today() } })
      const usable = Object.fromEntries(Object.entries(fields).filter(([key]) => labels[key]))
      onFill(usable)
      setFilled(Object.keys(usable).map((key) => labels[key]))
      if (Object.keys(usable).length) setText('')
    } catch (err) {
      setError(err.message)
    } finally {
      setWorking(false)
    }
  }

  return (
    <section className="space-y-3 rounded-2xl bg-pine-50 p-4 ring-1 ring-pine-700/15" aria-label="Fill by voice">
      <div className="flex flex-wrap items-center gap-3">
        {supported ? (
          <button
            type="button"
            className={listening ? 'btn-danger' : 'btn-primary'}
            onClick={() => {
              setError('')
              setFilled(null)
              if (listening) stop()
              else start(text)
            }}
            disabled={busy}
          >
            {listening ? <Square className="size-4 fill-current" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
            {listening ? 'முடிந்தது · Done' : 'தமிழில் பேசுங்கள் · Speak'}
          </button>
        ) : null}
        <p className="text-sm text-muted" role="status">
          {listening ? 'கேட்கிறது… Listening…' : busy ? (
            <span className="inline-flex items-center gap-2">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> படிவம் நிரப்பப்படுகிறது… Filling the form…
            </span>
          ) : ''}
        </p>
      </div>

      <p className="text-sm leading-6 text-ink" lang="ta">
        <span className="font-semibold">உதாரணம்:</span> {example}
      </p>

      <label className="block">
        <span className="sr-only">What was heard, or type here in Tamil or English</span>
        <textarea
          className="field min-h-20 resize-y"
          rows={2}
          maxLength={2000}
          placeholder="நீங்கள் பேசுவது இங்கே தோன்றும். இங்கே தட்டச்சும் செய்யலாம். · Your words appear here. You can also type."
          value={text}
          onChange={(event) => setText(event.target.value)}
          readOnly={listening || busy}
        />
      </label>
      {text.trim() && !listening && !busy ? (
        <button type="button" className="btn-secondary" onClick={() => fill(text)}>
          படிவத்தை நிரப்பு · Fill the form
        </button>
      ) : null}

      {problem || error ? <Alert>{error || problem}</Alert> : null}
      {filled?.length ? (
        <Alert tone="success">
          <strong>நிரப்பப்பட்டது · Filled:</strong> {filled.join(', ')}. சேமிக்கும் முன் சரிபார்க்கவும். Please check each one
          before saving.
        </Alert>
      ) : null}
      {filled && !filled.length ? <Alert>விவரங்கள் கிடைக்கவில்லை. No details were found. Please try again.</Alert> : null}
      <p className="text-xs text-muted">
        Your voice is turned into text by your browser, and the text is translated by an AI service (Claude).
      </p>
    </section>
  )
}
