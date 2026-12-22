import { useCallback, useEffect, useRef, useState } from 'react'

const Recognition = typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition

const PROBLEMS = {
  'not-allowed': 'The microphone is blocked. Allow it for this site in your browser, then try again.',
  'service-not-allowed': 'This browser does not allow speech. Try Chrome, or use the microphone on your phone keyboard.',
  'audio-capture': 'No microphone was found.',
  network: 'Speech needs the internet. Check your connection and try again.',
  'language-not-supported': 'This browser does not support Tamil speech. Try Chrome, or use the microphone on your phone keyboard.',
}

/**
 * Tamil speech → text, using the browser's own speech recognition.
 * It listens one phrase at a time and restarts after each pause: the browser's
 * "continuous" mode repeats words on Android.
 * onText(text) gets everything heard so far; onDone(text) runs once when listening ends.
 */
export function useDictation({ onText, onDone }) {
  const [listening, setListening] = useState(false)
  const [problem, setProblem] = useState('')
  const session = useRef(null)
  const latest = useRef({ onText, onDone })
  useEffect(() => {
    latest.current = { onText, onDone }
  })
  useEffect(
    () => () => {
      const s = session.current
      session.current = null
      s?.recognition?.abort()
    },
    [],
  )

  const start = useCallback((existing = '') => {
    if (!Recognition || session.current) return
    const s = { said: existing.trim(), phrase: '', stopping: false, silences: 0 }
    session.current = s
    setProblem('')
    setListening(true)
    const join = () => [s.said, s.phrase].filter(Boolean).join(' ')

    const finish = () => {
      if (session.current !== s) return
      session.current = null
      setListening(false)
      latest.current.onDone(join())
    }

    const listen = () => {
      const r = new Recognition()
      s.recognition = r
      r.lang = 'ta-IN'
      r.continuous = false
      r.interimResults = true
      r.onresult = (event) => {
        if (session.current !== s) return
        s.phrase = Array.from(event.results, (result) => result[0].transcript).join('').trim()
        latest.current.onText(join())
      }
      r.onerror = (event) => {
        if (session.current !== s || event.error === 'no-speech' || event.error === 'aborted') return
        setProblem(PROBLEMS[event.error] ?? 'Speech stopped working. Please try again.')
        s.stopping = true
      }
      r.onend = () => {
        if (session.current !== s) return
        s.silences = s.phrase ? 0 : s.silences + 1
        s.said = join()
        s.phrase = ''
        // Two silent spells in a row means they have finished.
        if (s.stopping || s.silences >= 2) finish()
        else listen()
      }
      try {
        r.start()
      } catch {
        finish()
      }
    }
    listen()
  }, [])

  const stop = useCallback(() => {
    const s = session.current
    if (!s) return
    s.stopping = true
    s.recognition?.stop()
  }, [])

  return { supported: Boolean(Recognition), listening, problem, start, stop }
}
