'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

/**
 * "Continue with Google" button.
 *
 * Google accounts arrive pre-verified, so this path skips email confirmation
 * entirely — which matters because the project's built-in email sender is
 * capped at 2 messages per hour.
 */
export default function GoogleButton({ onError }) {
  const [loading, setLoading] = useState(false)

  async function handleGoogle() {
    setLoading(true)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
    // On success the browser navigates away, so this only runs on failure.
    if (error) {
      onError?.(error.message)
      setLoading(false)
    }
  }

  return (
    <motion.button
      type="button"
      onClick={handleGoogle}
      disabled={loading}
      whileTap={{ scale: 0.98 }}
      className={cn(
        'w-full rounded-xl px-4 py-3 text-sm font-semibold',
        'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200',
        'border border-slate-300 dark:border-slate-700',
        'hover:bg-slate-50 dark:hover:bg-slate-700',
        'focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900',
        'transition-colors duration-150 cursor-pointer',
        'flex items-center justify-center gap-2.5',
        loading && 'opacity-70 cursor-not-allowed'
      )}
    >
      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0012 23z" />
        <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 010-4.22V7.05H2.18a11 11 0 000 9.9l3.66-2.84z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1a11 11 0 00-9.82 6.05l3.66 2.84c.87-2.6 3.3-4.51 6.16-4.51z" />
      </svg>
      {loading ? 'Redirecting...' : 'Continue with Google'}
    </motion.button>
  )
}
