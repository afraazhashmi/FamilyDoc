'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import { Logo } from '@/components/app-header'
import ThemeToggle from '@/components/theme-toggle'
import { Button, Card, Icon } from '@/components/ui'

const STEPS = [
  { icon: 'users', title: 'Add your family', text: 'Make a page for each person: a parent, a child, yourself.' },
  { icon: 'camera', title: 'Scan or search medicines', text: 'Photograph the medicine strip, or type its name. We find what is inside.' },
  { icon: 'check', title: 'See what to check', text: 'A daily timetable, reminders, and a clear note if two medicines share an ingredient.' },
]

const FEATURES = [
  { icon: 'alert', title: 'Spot repeats', text: 'Many Indian brands share the same ingredient, for example paracetamol. We tell you when two of yours do.' },
  { icon: 'clock', title: 'A simple timetable', text: 'Morning, afternoon, evening and night, with food instructions and gaps between medicines worked out.' },
  { icon: 'file', title: 'Documents in one place', text: 'Keep prescriptions and lab reports together. We read them and make them easy to search.' },
  { icon: 'shield', title: 'Private to you', text: 'Only your account can open your family\'s records. We never share them.' },
]

export default function HomePage() {
  const router = useRouter()
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) router.replace('/dashboard')
      else setChecking(false)
    })
  }, [router])

  if (checking) return null

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-4 py-4 sm:px-6">
        <Logo />
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Account">
          <ThemeToggle />
          <Button as={Link} href="/login" variant="ghost">Sign in</Button>
          {/* Wrapped, not given `hidden` directly: Button's own display class would win over it. */}
          <span className="hidden sm:inline-flex"><Button as={Link} href="/signup">Create account</Button></span>
        </nav>
      </header>

      <section className="mx-auto w-full max-w-3xl px-4 pb-14 pt-10 text-center sm:px-6 sm:pt-16">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: 'easeOut' }}>
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-50 sm:text-5xl">
            Your family&apos;s medicines, <span className="text-brand-700 dark:text-brand-300">safe and simple.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-xl text-slate-700 dark:text-slate-300">
            Scan a medicine strip. See what is inside, when to take it, and whether any two medicines overlap.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button as={Link} href="/signup" size="lg" className="w-full sm:w-auto">Get started, it is free <Icon name="chevronRight" /></Button>
            <Button as={Link} href="/login" variant="secondary" size="lg" className="w-full sm:w-auto">I already have an account</Button>
          </div>
        </motion.div>
      </section>

      <section aria-labelledby="how" className="mx-auto w-full max-w-5xl px-4 pb-14 sm:px-6">
        <h2 id="how" className="mb-6 text-center text-3xl font-bold text-slate-900 dark:text-slate-50">How it works</h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <Card className="h-full space-y-3 p-6">
                <span className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-100 text-brand-800 dark:bg-slate-800 dark:text-brand-200"><Icon name={s.icon} className="h-6 w-6" /></span>
                  <span className="text-lg font-bold text-brand-800 dark:text-brand-300">Step {i + 1}</span>
                </span>
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-50">{s.title}</h3>
                <p className="text-slate-700 dark:text-slate-300">{s.text}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="why" className="mx-auto w-full max-w-5xl px-4 pb-14 sm:px-6">
        <h2 id="why" className="mb-6 text-center text-3xl font-bold text-slate-900 dark:text-slate-50">Made for real families</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map(f => (
            <Card key={f.title} className="flex gap-4 p-6">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-slate-800 dark:text-emerald-300"><Icon name={f.icon} className="h-6 w-6" /></span>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-50">{f.title}</h3>
                <p className="mt-1 text-slate-700 dark:text-slate-300">{f.text}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 pb-16 sm:px-6">
        <div className="rounded-3xl bg-brand-900 px-6 py-10 text-center text-white sm:px-12">
          <h2 className="text-3xl font-bold">Ready to try it?</h2>
          <p className="mx-auto mt-2 max-w-xl text-lg text-brand-100">Open the demo to look around with example family members, or create your own account.</p>
          <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/signup" className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-white px-6 text-base font-semibold text-brand-900 transition-colors duration-200 hover:bg-brand-50 sm:w-auto">Create a free account</Link>
            <Link href="/login" className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-white/60 px-6 text-base font-semibold text-white transition-colors duration-200 hover:bg-white/10 sm:w-auto">Try the demo</Link>
          </div>
        </div>
        <p className="mx-auto mt-6 max-w-2xl text-center text-slate-600 dark:text-slate-400">
          FamilyDoc gives information only and is not medical advice. Please talk to your doctor or pharmacist about your medicines.
        </p>
      </section>

      <footer className="mt-auto border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-6">
          <span className="text-slate-700 dark:text-slate-300">© {new Date().getFullYear()} FamilyDoc</span>
          <span className="flex gap-4">
            <Link href="/privacy" className="text-slate-700 underline-offset-2 hover:underline dark:text-slate-300">Privacy</Link>
            <Link href="/terms" className="text-slate-700 underline-offset-2 hover:underline dark:text-slate-300">Terms</Link>
          </span>
        </div>
      </footer>
    </div>
  )
}
