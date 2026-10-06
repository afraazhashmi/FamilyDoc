'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { Badge, Icon, Spinner } from '@/components/ui'
import { friendlyDate } from '@/lib/ui-helpers'
import { cn } from '@/lib/utils'

/** One prescription or report in a list. The whole card opens it. */
export default function DocumentCard({ document, index = 0, similarity }) {
  const isFailed = document.status === 'failed'
  const isPrescription = document.doc_type === 'prescription'
  const title = document.title || (isPrescription ? 'Prescription' : 'Medical report')
  const date = friendlyDate(document.date) || friendlyDate(document.created_at)

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut', delay: Math.min(index, 8) * 0.05 }}
    >
      <Link
        href={`/documents/${document.id}`}
        aria-label={`Open ${title}`}
        className={cn(
          'group flex items-start gap-4 rounded-2xl border p-4 shadow-sm transition-all duration-200 hover:shadow-md',
          isFailed
            ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950'
            : 'border-slate-200 bg-white hover:border-brand-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-700'
        )}
      >
        <span className={cn(
          'flex h-12 w-12 shrink-0 items-center justify-center rounded-xl',
          isPrescription ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200' : 'bg-brand-100 text-brand-800 dark:bg-slate-800 dark:text-brand-200'
        )}>
          <Icon name="file" className="h-6 w-6" />
        </span>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-lg font-semibold leading-snug text-slate-900 dark:text-slate-50">{title}</p>
            {/* The type is already the title when the document has none, so do not say it twice. */}
            {document.title && <Badge tone={isPrescription ? 'good' : 'info'}>{isPrescription ? 'Prescription' : 'Report'}</Badge>}
          </div>
          <p className="text-slate-700 dark:text-slate-200">
            {[document.doctor, date].filter(Boolean).join(' · ') || 'No details yet'}
          </p>
          {similarity !== undefined && (
            <Badge tone="info">{Math.round(similarity * 100)}% match</Badge>
          )}
          {document.status === 'processing' && (
            <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200"><Spinner className="h-4 w-4" /> Still being read…</p>
          )}
          {isFailed && (
            <p className="flex items-center gap-2 font-medium text-red-800 dark:text-red-200"><Icon name="alert" className="h-4 w-4" /> We could not read this document</p>
          )}
        </div>

        {!isFailed && <Icon name="chevronRight" className="mt-3 h-5 w-5 text-slate-400 transition-colors duration-200 group-hover:text-brand-700 dark:group-hover:text-brand-300" />}
      </Link>
    </motion.div>
  )
}
