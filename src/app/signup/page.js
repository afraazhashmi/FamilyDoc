'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import AuthShell from '@/components/auth-shell'
import GoogleButton from '@/components/google-button'
import { Banner, Button, Card, Field, Icon, inputClass } from '@/components/ui'

export default function SignupPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) router.replace('/dashboard')
      else setChecking(false)
    })
  }, [router])

  async function handleSignup(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const { error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    })

    if (authError) {
      setError(authError.message)
      setLoading(false)
    } else {
      setSuccess(true)
      setLoading(false)
    }
  }

  if (checking) return null

  if (success) {
    return (
      <AuthShell title="Check your email" subtitle="One more step to start.">
        <Card className="space-y-4 p-6 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            <Icon name="check" className="h-7 w-7" strokeWidth={2.5} />
          </span>
          <p className="text-lg text-slate-800 dark:text-slate-100">
            We sent a link to <span className="font-semibold">{email}</span>. Open it to switch on your account.
          </p>
          <Link href="/login" className="inline-block font-semibold text-brand-800 underline-offset-2 hover:underline dark:text-brand-300">Back to sign in</Link>
        </Card>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Create your account" subtitle="It only takes a minute, and it is free.">
      <form onSubmit={handleSignup} className="space-y-5">
        {error && <Banner level="alert"><p>{error}</p></Banner>}

        <Field label="Email" htmlFor="email">
          <input
            id="email" type="email" autoComplete="email" required value={email}
            onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className={inputClass}
          />
        </Field>

        <Field label="Choose a password" htmlFor="password" hint="At least 6 characters">
          <input
            id="password" type="password" autoComplete="new-password" required minLength={6} value={password}
            onChange={e => setPassword(e.target.value)} placeholder="At least 6 characters" className={inputClass}
          />
        </Field>

        <Button type="submit" size="lg" className="w-full" loading={loading}>
          {loading ? 'Creating your account…' : 'Create account'}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-slate-600 dark:text-slate-300" aria-hidden="true">
        <span className="h-px flex-1 bg-slate-300 dark:bg-slate-700" /> or <span className="h-px flex-1 bg-slate-300 dark:bg-slate-700" />
      </div>

      <GoogleButton onError={setError} />

      <p className="mt-8 text-center text-lg text-slate-700 dark:text-slate-300">
        Already have an account?{' '}
        <Link href="/login" className="font-semibold text-brand-800 underline-offset-2 hover:underline dark:text-brand-300">Sign in</Link>
      </p>
    </AuthShell>
  )
}
