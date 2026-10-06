import Link from 'next/link'
import { Icon } from '@/components/ui'
import { Logo } from '@/components/app-header'
import ThemeToggle from '@/components/theme-toggle'

const PROMISES = [
  { icon: 'users', text: 'Everyone in your family, in one safe place' },
  { icon: 'camera', text: 'Scan a medicine strip and we check what is inside' },
  { icon: 'alert', text: 'Spot medicines that may not go well together' },
  { icon: 'bell', text: 'A simple daily timetable and reminders' },
]

/** The page around the sign-in and sign-up forms. */
export default function AuthShell({ title, subtitle, children }) {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-brand-900 p-12 text-white lg:flex">
        <Link href="/" className="inline-flex items-center gap-2.5 text-white">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand-900"><Icon name="heart" className="h-5 w-5" strokeWidth={2.2} /></span>
          <span className="text-xl font-bold">FamilyDoc</span>
        </Link>
        <div className="space-y-6">
          <h2 className="text-4xl font-bold leading-tight">Your family&apos;s health, easy to keep track of.</h2>
          <ul className="space-y-4 text-lg">
            {PROMISES.map(p => (
              <li key={p.text} className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15"><Icon name={p.icon} className="h-5 w-5" /></span>
                {p.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-brand-100">For information only. Not a replacement for your doctor or pharmacist.</p>
      </aside>

      <section className="flex flex-col px-4 py-6 sm:px-8">
        <div className="flex items-center justify-between lg:justify-end">
          <Link href="/" className="lg:hidden" aria-label="FamilyDoc home"><Logo /></Link>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{title}</h1>
          <p className="mt-1 text-lg text-slate-600 dark:text-slate-300">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-8 text-center text-sm text-slate-600 dark:text-slate-400">
            <Link href="/privacy" className="underline-offset-2 hover:underline">Privacy</Link>
            <span className="mx-2" aria-hidden="true">·</span>
            <Link href="/terms" className="underline-offset-2 hover:underline">Terms</Link>
          </p>
        </div>
      </section>
    </main>
  )
}
