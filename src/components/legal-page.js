import Link from 'next/link'
import { Icon } from '@/components/ui'
import { Logo } from '@/components/app-header'
import ThemeToggle from '@/components/theme-toggle'

/**
 * Shared shell for the privacy policy and terms pages. These exist because
 * Google requires a public home page, privacy policy and terms link before an
 * External OAuth app can be published to production.
 */
export default function LegalPage({ title, updated, children }) {
  return (
    <main className="min-h-screen px-4 pb-16 pt-5 sm:pt-8">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <header className="flex items-center justify-between">
          <Link href="/" aria-label="FamilyDoc home"><Logo /></Link>
          <ThemeToggle />
        </header>

        <Link href="/login" className="inline-flex min-h-11 items-center gap-1 rounded-xl pr-3 font-medium text-brand-800 hover:underline dark:text-brand-300">
          <Icon name="chevronLeft" /> Back to FamilyDoc
        </Link>

        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{title}</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-300">Last updated {updated}</p>
        </div>

        <div className="space-y-8 text-lg leading-relaxed text-slate-800 dark:text-slate-100">
          {children}
        </div>
      </div>
    </main>
  )
}

export function Section({ heading, children }) {
  return (
    <section>
      <h2 className="mb-2 text-xl font-bold text-slate-900 dark:text-slate-50">{heading}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  )
}
