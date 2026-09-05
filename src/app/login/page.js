'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import GoogleButton from '@/components/google-button'
import { cn } from '@/lib/utils'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) router.replace('/dashboard')
      else setChecking(false)
    })
  }, [router])

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const { error: authError } = await supabase.auth.signInWithPassword({ email, password })

    if (authError) {
      setError(authError.message)
      setLoading(false)
    } else {
      router.replace('/dashboard')
    }
  }

  async function handleDemo() {
    setError('')
    setLoading(true)
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: 'demo@familydoc.app',
      password: 'demo12345',
    })
    if (authError) {
      setError(authError.message)
      setLoading(false)
    } else {
      router.replace('/dashboard')
    }
  }

  if (checking) return null

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
        className="w-full max-w-md"
      >
        {/* Logo / Brand */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-sky-500 mb-4">
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-50">Welcome back</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Sign in to FamilyDoc</p>
        </div>

        {/* Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
          <form onSubmit={handleLogin} className="space-y-5">
            {/* Error message */}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-lg bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 px-4 py-3 text-sm text-red-600 dark:text-red-400"
              >
                {error}
              </motion.div>
            )}

            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={cn(
                  'w-full rounded-xl border bg-slate-50 dark:bg-slate-800 px-4 py-3 text-sm',
                  'text-slate-900 dark:text-slate-50 placeholder-slate-400 dark:placeholder-slate-500',
                  'border-slate-300 dark:border-slate-700',
                  'focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent',
                  'transition-colors duration-150'
                )}
              />
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className={cn(
                  'w-full rounded-xl border bg-slate-50 dark:bg-slate-800 px-4 py-3 text-sm',
                  'text-slate-900 dark:text-slate-50 placeholder-slate-400 dark:placeholder-slate-500',
                  'border-slate-300 dark:border-slate-700',
                  'focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent',
                  'transition-colors duration-150'
                )}
              />
            </div>

            {/* Submit */}
            <motion.button
              type="submit"
              disabled={loading}
              whileTap={{ scale: 0.98 }}
              className={cn(
                'w-full rounded-xl px-4 py-3 text-sm font-semibold text-white',
                'bg-sky-500 hover:bg-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2',
                'dark:focus:ring-offset-slate-900',
                'transition-colors duration-150 cursor-pointer',
                'flex items-center justify-center gap-2',
                loading && 'opacity-70 cursor-not-allowed'
              )}
            >
              {loading && (
                <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
              )}
              {loading ? 'Signing in...' : 'Sign in'}
            </motion.button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-5">
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-xs text-slate-400 dark:text-slate-500">or</span>
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <GoogleButton onError={setError} />

          {/* Demo access — lets a visitor see the app without signing up */}
          <button
            type="button"
            onClick={handleDemo}
            disabled={loading}
            className={cn(
              'w-full mt-5 rounded-xl border border-dashed px-4 py-3 text-sm',
              'border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40',
              'text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-950',
              'transition-colors duration-150 cursor-pointer',
              loading && 'opacity-70 cursor-not-allowed'
            )}
          >
            <span className="font-medium">Try the demo</span>
            <span className="block text-xs text-sky-600/80 dark:text-sky-400/80 mt-0.5">
              Sign in as demo@familydoc.app — no signup needed
            </span>
          </button>

          {/* Switch link */}
          <p className="text-center text-sm text-slate-500 dark:text-slate-400 mt-6">
            Don't have an account?{' '}
            <Link
              href="/signup"
              className="font-medium text-sky-500 hover:text-sky-600 transition-colors duration-150"
            >
              Sign up
            </Link>
          </p>
        </div>

        {/* Legal links — also required to be publicly reachable for Google OAuth */}
        <p className="text-center text-xs text-slate-400 dark:text-slate-500 mt-6">
          <Link href="/privacy" className="hover:text-slate-600 dark:hover:text-slate-300 transition-colors duration-150">
            Privacy
          </Link>
          <span className="mx-2">&middot;</span>
          <Link href="/terms" className="hover:text-slate-600 dark:hover:text-slate-300 transition-colors duration-150">
            Terms
          </Link>
        </p>
      </motion.div>
    </main>
  )
}
