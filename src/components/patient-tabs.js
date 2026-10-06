'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Icon } from '@/components/ui'
import { cn } from '@/lib/utils'

const TABS = [
  { href: '', label: 'Today', icon: 'home' },
  { href: '/meds', label: 'Medicines', icon: 'pill' },
  { href: '/documents', label: 'Documents', icon: 'file' },
]

/** Tabs under the person's name on larger screens, and a thumb-reachable bar at the bottom on phones. */
export default function PatientTabs({ patientId }) {
  const pathname = usePathname()
  const base = `/patients/${patientId}`
  const activeHref = TABS.find(t => t.href !== '' && pathname.startsWith(base + t.href))?.href ?? ''

  return (
    <>
      {/* Larger screens */}
      <nav aria-label="Sections" className="hidden sm:flex gap-1 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-800">
        {TABS.map(t => {
          const active = t.href === activeHref
          return (
            <Link
              key={t.label} href={base + t.href} aria-current={active ? 'page' : undefined}
              className={cn(
                'flex-1 inline-flex items-center justify-center gap-2 min-h-11 rounded-xl text-base font-semibold transition-colors duration-200',
                active
                  ? 'bg-white text-brand-800 shadow-sm dark:bg-slate-950 dark:text-brand-300'
                  : 'text-slate-700 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-700/60'
              )}
            >
              <Icon name={t.icon} /> {t.label}
            </Link>
          )
        })}
      </nav>

      {/* Phones */}
      {/* mb-0: the page's vertical-spacing rule would otherwise lift this bar off the bottom edge. */}
      <nav aria-label="Sections" className="sm:hidden fixed inset-x-0 bottom-0 mb-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-3xl">
          {TABS.map(t => {
            const active = t.href === activeHref
            return (
              <Link
                key={t.label} href={base + t.href} aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex-1 flex flex-col items-center justify-center gap-0.5 min-h-16 text-sm font-semibold transition-colors duration-200',
                  active ? 'text-brand-800 dark:text-brand-300' : 'text-slate-600 dark:text-slate-400'
                )}
              >
                <span className={cn('rounded-full px-5 py-1 transition-colors duration-200', active && 'bg-brand-100 dark:bg-brand-900/60')}>
                  <Icon name={t.icon} className="w-6 h-6" />
                </span>
                {t.label}
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
