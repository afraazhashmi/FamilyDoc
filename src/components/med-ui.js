import { cn } from '@/lib/utils'

const TONES = {
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:ring-emerald-800',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-900/20 dark:text-sky-300 dark:ring-sky-800',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:ring-amber-800',
  red: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-900/20 dark:text-red-300 dark:ring-red-800',
  slate: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
}

export const BADGES = {
  verified: { label: 'Matches database', tone: 'emerald' },
  database_only: { label: 'From database', tone: 'sky' },
  brand: { label: 'From database', tone: 'sky' },
  printed_only: { label: 'Read from strip only', tone: 'amber' },
  generic: { label: 'Generic ingredient', tone: 'sky' },
  user_chose_database: { label: 'Database version chosen', tone: 'sky' },
  user_chose_printed: { label: 'Printed version chosen', tone: 'amber' },
  unresolved: { label: 'Not identified · left out of checks', tone: 'slate' },
}

export function Badge({ kind }) {
  const b = BADGES[kind] ?? BADGES.unresolved
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', TONES[b.tone])}>
      {b.label}
    </span>
  )
}

export const SEVERITY = {
  major: { label: 'Major', tone: 'red' },
  moderate: { label: 'Moderate', tone: 'amber' },
  minor: { label: 'Minor', tone: 'emerald' },
  info: { label: 'Note', tone: 'slate' },
}

export function SeverityChip({ severity }) {
  const s = SEVERITY[severity] ?? SEVERITY.info
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset', TONES[s.tone])}>
      {s.label}
    </span>
  )
}

export const CARD = 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm'
export const BTN_PRIMARY = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-sm font-medium px-4 py-2 transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
export const BTN_GHOST = 'inline-flex items-center justify-center gap-1.5 rounded-xl text-sm font-medium px-3 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-200 cursor-pointer disabled:opacity-50'
export const INPUT = 'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500'
