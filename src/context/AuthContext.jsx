import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { AuthContext } from './auth-context'

async function fetchProfile(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  // Members can't read their referrer's full profile (visibility rules),
  // so the database offers just the name and role for the badge.
  let referrer = null
  if (data.referred_by_id) {
    const { data: referrerRows, error: referrerError } = await supabase.rpc('my_referrer')
    if (!referrerError) referrer = referrerRows?.[0] ?? null
  }

  return { ...data, referrer }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [profileError, setProfileError] = useState('')
  const [loading, setLoading] = useState(true)
  const profileUserId = useRef(null)
  const ticket = useRef(0)

  useEffect(() => {
    let active = true

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null
      setUser(nextUser)

      if (!nextUser) {
        ticket.current += 1
        profileUserId.current = null
        setProfile(null)
        setProfileError('')
        setLoading(false)
        return
      }

      if (profileUserId.current !== nextUser.id) {
        setProfile(null)
        setLoading(true)
      }

      const myTicket = ++ticket.current
      const userId = nextUser.id

      // Profile reads must not run inside the auth callback or the client can deadlock.
      setTimeout(() => {
        void (async () => {
          try {
            const nextProfile = await fetchProfile(userId)
            if (!active || myTicket !== ticket.current) return
            setProfile(nextProfile)
            setProfileError('')
          } catch (error) {
            console.error('Failed to load profile', error)
            if (!active || myTicket !== ticket.current) return
            setProfile(null)
            setProfileError(error?.message || 'Could not load your profile.')
          } finally {
            if (active && myTicket === ticket.current) {
              profileUserId.current = userId
              setLoading(false)
            }
          }
        })()
      }, 0)
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }, [])

  return (
    <AuthContext.Provider value={{ user, profile, profileError, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}
