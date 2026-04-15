'use client'

import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(dateStr) {
  if (!dateStr) return null
  try {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return dateStr
  }
}

// ── Sub-components ────────────────────────────────────────────────────────────

function DocTypeIcon({ docType }) {
  const isPrescription = docType === 'prescription'
  return (
    <div className={cn(
      'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
      isPrescription
        ? 'bg-emerald-50 dark:bg-emerald-900/30'
        : 'bg-sky-50 dark:bg-sky-900/30'
    )}>
      {isPrescription ? (
        <svg className="w-5 h-5 text-emerald-600 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ) : (
        <svg className="w-5 h-5 text-sky-600 dark:text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      )}
    </div>
  )
}

function DocTypeBadge({ docType }) {
  const isPrescription = docType === 'prescription'
  return (
    <span className={cn(
      'text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 capitalize',
      isPrescription
        ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400'
        : 'bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-400'
    )}>
      {isPrescription ? 'Prescription' : 'Report'}
    </span>
  )
}

function StatusRow({ status }) {
  if (status === 'processing') {
    return (
      <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
        <svg className="w-3.5 h-3.5 animate-spin text-sky-500 shrink-0" fill="none" viewBox="0 0 24 24" aria-hidden="true">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
        </svg>
        Processing…
      </span>
    )
  }
  if (status === 'failed') {
    return (
      <span className="flex items-center gap-1.5 text-xs text-red-500 dark:text-red-400">
        <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        Processing failed
      </span>
    )
  }
  return null
}

// ── Main component ────────────────────────────────────────────────────────────

export default function DocumentCard({ document, index, similarity }) {
  const router = useRouter()
  const isFailed = document.status === 'failed'
  const displayDate = formatDate(document.date) ?? formatDate(document.created_at)
  const title = document.title || (document.doc_type === 'prescription' ? 'Prescription' : 'Medical Report')

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut', delay: index * 0.06 }}
    >
      <button
        onClick={() => router.push(`/documents/${document.id}`)}
        className={cn(
          'w-full text-left rounded-2xl border transition-all duration-200 cursor-pointer group',
          isFailed
            ? 'bg-red-50/50 dark:bg-red-900/10 border-red-200 dark:border-red-900/50 shadow-sm'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md hover:border-sky-200 dark:hover:border-sky-800'
        )}
        aria-label={`View ${title}`}
      >
        <div className="p-4 flex items-start gap-3">
          <DocTypeIcon docType={document.doc_type} />

          {/* Body */}
          <div className="flex-1 min-w-0 space-y-1.5">
            {/* Title + badge row */}
            <div className="flex items-start justify-between gap-2">
              <p className={cn(
                'text-sm font-semibold leading-snug line-clamp-1',
                isFailed
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-900 dark:text-slate-50'
              )}>
                {title}
              </p>
              <DocTypeBadge docType={document.doc_type} />
            </div>

            {/* Doctor + date meta */}
            <div className="flex items-center gap-3 flex-wrap">
              {document.doctor && (
                <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  {document.doctor}
                </span>
              )}
              {displayDate && (
                <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                  <svg className="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  {displayDate}
                </span>
              )}
              {similarity !== undefined && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-600 dark:text-teal-400">
                  {Math.round(similarity * 100)}% match
                </span>
              )}
            </div>

            {/* Status row (only for non-completed) */}
            {document.status && document.status !== 'completed' && (
              <StatusRow status={document.status} />
            )}
          </div>

          {/* Chevron — hide on failed */}
          {!isFailed && (
            <svg
              className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-sky-400 dark:group-hover:text-sky-500 mt-0.5 shrink-0 transition-colors duration-150"
              fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          )}
        </div>
      </button>
    </motion.div>
  )
}
