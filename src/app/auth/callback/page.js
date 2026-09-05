'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

/**
 * Landing page for the OAuth redirect.
 *
 * supabase-js exchanges the code in the URL for a session as part of client
 * initialisation, so by the time getSession() resolves the session is either
 * there or the sign-in genuinely failed. onAuthStateChange covers the case
 * where the exchange settles a moment later.
 */
export default function AuthCallbackPage() {
  const router = useRouter()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let done = false

    const finish = (session) => {
      if (done) return
      done = true
      router.replace(session ? '/dashboard' : '/login?error=oauth')
    }

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) finish(session)
    })

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) finish(session)
      else {
        // Give the code exchange a moment before declaring failure.
        setTimeout(() => {
          if (!done) {
            setFailed(true)
            finish(null)
          }
        }, 3000)
      }
    })

    return () => listener?.subscription?.unsubscribe()
  }, [router])

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {failed ? 'Sign-in failed, redirecting...' : 'Signing you in...'}
      </p>
    </main>
  )
}
