import { useState } from 'react'
import { Mic, Square } from 'lucide-react'
import { Alert } from './FormControls'
import { today } from '../lib/new-users'
import { fillFromSpeech } from '../lib/tamil-form'
import { useDictation } from '../lib/use-dictation'

/**
 * "Speak in Tamil" panel. Fills form boxes through onFill(fields); never saves.
 * `labels` maps field names to what the coach sees, and limits what may be filled.
 */
export default function VoiceFill({ example, labels, onFill }) {
  const [text, setText] = useState('')
  const [result, setResult] = useState(null)
  const { supported, listening, problem, start, stop } = useDictation({ onText: setText, onDone: fill })

  function fill(spoken) {
    if (!spoken.trim()) return
    const { fields, unclear } = fillFromSpeech(spoken, today())
    const usable = Object.fromEntries(Object.entries(fields).filter(([key]) => labels[key]))
    onFill(usable)
    setResult({
      filled: Object.keys(usable).map((key) => labels[key]),
      unclear: unclear.filter((key) => labels[key]).map((key) => labels[key]),
    })
  }

  return (
    <section className="space-y-3 rounded-2xl bg-pine-50 p-4 ring-1 ring-pine-700/15" aria-label="Fill by voice">
      <div className="flex flex-wrap items-center gap-3">
        {supported ? (
          <button
            type="button"
            className={listening ? 'btn-danger' : 'btn-primary'}
            onClick={() => {
              if (listening) return stop()
              setResult(null)
              setText('')
              start()
            }}
          >
            {listening ? <Square className="size-4 fill-current" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
            {listening ? 'முடிந்தது · Done' : 'தமிழில் பேசுங்கள் · Speak'}
          </button>
        ) : null}
        <p className="text-sm text-muted" role="status">
          {listening ? 'கேட்கிறது… Listening…' : ''}
        </p>
      </div>

      <p className="text-sm leading-6 text-ink" lang="ta">
        ஒவ்வொரு விவரத்தின் பெயரைச் சொல்லி, பிறகு அதன் மதிப்பைச் சொல்லுங்கள்.
        <br />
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
          readOnly={listening}
        />
      </label>
      {text.trim() && !listening ? (
        <button type="button" className="btn-secondary" onClick={() => fill(text)}>
          படிவத்தை நிரப்பு · Fill the form
        </button>
      ) : null}

      {problem ? <Alert>{problem}</Alert> : null}
      {result?.filled.length ? (
        <Alert tone="success">
          <strong>நிரப்பப்பட்டது · Filled:</strong> {result.filled.join(', ')}. சேமிக்கும் முன் சரிபார்க்கவும். Please check each
          one before saving.
        </Alert>
      ) : null}
      {result?.unclear.length ? (
        <Alert>
          <strong>புரியவில்லை · Not clear:</strong> {result.unclear.join(', ')}. மீண்டும் சொல்லுங்கள். Say these again, or type
          them in.
        </Alert>
      ) : null}
      {result && !result.filled.length && !result.unclear.length ? (
        <Alert>விவரங்கள் கிடைக்கவில்லை. No details were found. Say the name of each box, then its value.</Alert>
      ) : null}
      <p className="text-xs text-muted">
        Your browser turns your voice into text (Chrome uses Google for this). The form is then filled here, without any
        other service.
      </p>
    </section>
  )
}
