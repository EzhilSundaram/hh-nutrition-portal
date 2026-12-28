import { useEffect, useState } from 'react'
import { today } from './new-users'

/** The day being marked. A page left open overnight must not keep marking yesterday. */
export function useDay() {
  const [day, setDay] = useState(today)
  useEffect(() => {
    let current = today()
    function onReturn() {
      if (document.visibilityState !== 'visible' || today() === current) return
      const before = current
      current = today()
      setDay((d) => (d === before ? current : d))
    }
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [])
  return [day, setDay]
}
