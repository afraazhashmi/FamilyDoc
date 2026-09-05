import Link from 'next/link'

/**
 * Shared shell for the privacy policy and terms pages. These exist because
 * Google requires a public home page, privacy policy and terms link before an
 * External OAuth app can be published to production.
 */
export default function LegalPage({ title, updated, children }) {
  return (
    <main className="min-h-screen px-4 py-12">
      <div className="mx-auto w-full max-w-2xl">
        <Link
          href="/login"
          className="text-sm font-medium text-sky-500 hover:text-sky-600 transition-colors duration-150"
        >
          &larr; Back to FamilyDoc
        </Link>

        <h1 className="mt-6 text-2xl font-semibold text-slate-900 dark:text-slate-50">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Last updated {updated}
        </p>

        <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {children}
        </div>
      </div>
    </main>
  )
}

export function Section({ heading, children }) {
  return (
    <section>
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 mb-2">
        {heading}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  )
}
