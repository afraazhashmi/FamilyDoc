'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import AuthShell from '@/components/auth-shell'
import GoogleButton from '@/components/google-button'
import { Banner, Button, Field, inputClass } from '@/components/ui'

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
    <AuthShell title="Welcome back" subtitle="Sign in to see your family's medicines.">
      <form onSubmit={handleLogin} className="space-y-5">
        {error && <Banner level="alert"><p>{error}</p></Banner>}

        <Field label="Email" htmlFor="email">
          <input
            id="email" type="email" autoComplete="email" required value={email}
            onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className={inputClass}
          />
        </Field>

        <Field label="Password" htmlFor="password">
          <input
            id="password" type="password" autoComplete="current-password" required value={password}
            onChange={e => setPassword(e.target.value)} placeholder="Your password" className={inputClass}
          />
        </Field>

        <Button type="submit" size="lg" className="w-full" loading={loading}>
          {loading ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-slate-600 dark:text-slate-300" aria-hidden="true">
        <span className="h-px flex-1 bg-slate-300 dark:bg-slate-700" /> or <span className="h-px flex-1 bg-slate-300 dark:bg-slate-700" />
      </div>

      <GoogleButton onError={setError} />

      {/* Demo access: lets a visitor see the app without signing up */}
      <div className="mt-4 rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50 p-4 dark:border-brand-700 dark:bg-slate-900">
        <p className="font-semibold text-brand-900 dark:text-brand-200">Just looking around?</p>
        <p className="mb-3 text-slate-700 dark:text-slate-300">Try the demo with example family members. No sign-up needed.</p>
        <Button variant="secondary" className="w-full" onClick={handleDemo} disabled={loading}>Try the demo</Button>
      </div>

      <p className="mt-8 text-center text-lg text-slate-700 dark:text-slate-300">
        New to FamilyDoc?{' '}
        <Link href="/signup" className="font-semibold text-brand-800 underline-offset-2 hover:underline dark:text-brand-300">Create an account</Link>
      </p>
    </AuthShell>
  )
}
