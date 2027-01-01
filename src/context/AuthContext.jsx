import { createContext, useContext, useEffect, useState, useMemo } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(isSupabaseConfigured)

  async function refreshAdminStatus(currentUser) {
    if (!currentUser || !isSupabaseConfigured) { setIsAdmin(false); return }
    try {
      const { data } = await supabase.from('profiles').select('is_admin').eq('id', currentUser.id).single()
      setIsAdmin(!!data?.is_admin)
    } catch (err) {
      console.error('[OATHWEAR] Failed to check admin status:', err)
      setIsAdmin(false)
    }
  }

  useEffect(() => {
    if (!isSupabaseConfigured) { setLoading(false); return }

    supabase.auth.getSession()
      .then(async ({ data }) => {
        const sessionUser = data.session?.user ?? null
        setUser(sessionUser)
        await refreshAdminStatus(sessionUser)
      })
      .catch(err => {
        console.error('[OATHWEAR] Failed to load auth session:', err)
      })
      .finally(() => setLoading(false))

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const sessionUser = session?.user ?? null
      setUser(sessionUser)
      await refreshAdminStatus(sessionUser)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  async function signUp(email, password, profile) {
    if (!isSupabaseConfigured) return { error: { message: 'Backend not connected yet.' } }
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: { data: profile }
    })
    return { data, error }
  }

  async function signIn(email, password) {
    if (!isSupabaseConfigured) return { error: { message: 'Backend not connected yet.' } }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    return { data, error }
  }

  async function signOut() {
    if (!isSupabaseConfigured) return
    await supabase.auth.signOut()
  }

  async function resetPassword(email) {
    if (!isSupabaseConfigured) return { error: { message: 'Backend not connected yet.' } }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`
    })
    return { error }
  }

  // Memoized so a new object identity is only produced when something in
  // it actually changed � otherwise every AuthContext consumer app-wide
  // (which is most of the app: header, checkout, admin guard...)
  // re-renders on every render of this provider, not just when auth
  // state genuinely changes. Same pattern applied to every other context
  // provider in this codebase.
  const value = useMemo(() => ({
    user, isAdmin, loading, signUp, signIn, signOut, resetPassword
  }), [user, isAdmin, loading])

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
