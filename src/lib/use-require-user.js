'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

/** Signed-in pages call this: returns `ready` once a user is confirmed, otherwise sends them to sign in. */
export function useRequireUser() {
  const router = useRouter()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!alive) return
      if (!user) router.replace('/login')
      else setReady(true)
    })
    return () => { alive = false }
  }, [router])

  return ready
}
