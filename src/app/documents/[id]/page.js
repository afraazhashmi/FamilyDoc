'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import DocumentSummary from '@/components/document-summary'
import DocumentStructuredData from '@/components/document-structured-data'
import DocumentPreview from '@/components/document-preview'
import { cn } from '@/lib/utils'

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(str) {
  if (!str) return null
  try {
    return new Date(str).toLocaleDateString('en-IN', {
      day: 'numeric', month: 'long', year: 'numeric',
    })
  } catch {
    return str
  }
}

// ── Loading skeleton ──────────────────────────────────────────────────────────

function PageSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex gap-2 mb-4">
          <div className="h-6 w-24 bg-slate-200 dark:bg-slate-800 rounded-full" />
          <div className="h-6 w-20 bg-slate-200 dark:bg-slate-800 rounded-full" />
        </div>
        <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded-lg w-3/5 mb-2.5" />
        <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-lg w-2/5" />
      </div>
      {/* Summary */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
        <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-16 mb-4" />
        <div className="space-y-2">
          <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-full" />
          <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-5/6" />
          <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-3/5" />
        </div>
      </div>
      {/* Data */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5">
        <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-28 mb-4" />
        <div className="grid grid-cols-2 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="space-y-1.5">
              <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-14" />
              <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-24" />
            </div>
          ))}
        </div>
      </div>
      {/* Preview */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-24" />
        </div>
        <div className="h-64 bg-slate-100 dark:bg-slate-800" />
      </div>
    </div>
  )
}

// ── Status banner ─────────────────────────────────────────────────────────────

function StatusBanner({ status }) {
  if (status === 'processing') {
    return (
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl px-4 py-3.5 flex items-start gap-3"
      >
        <svg className="w-4 h-4 mt-0.5 animate-spin text-amber-500 shrink-0" fill="none" viewBox="0 0 24 24" aria-hidden="true">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
        </svg>
        <div>
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300">Still processing</p>
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
            This document is being analysed. Check back in a moment.
          </p>
        </div>
      </motion.div>
    )
  }
  if (status === 'failed') {
    return (
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl px-4 py-3.5 flex items-start gap-3"
      >
        <svg className="w-4 h-4 mt-0.5 text-red-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <div>
          <p className="text-sm font-medium text-red-800 dark:text-red-300">Processing failed</p>
          <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">
            We couldn't extract data from this document.
          </p>
        </div>
      </motion.div>
    )
  }
  return null
}

// ── Document header card ──────────────────────────────────────────────────────

function DocHeader({ doc }) {
  const isPrescription = doc.doc_type === 'prescription'
  const displayDate = formatDate(doc.date) ?? formatDate(doc.created_at)

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm"
    >
      {/* Badges */}
      <div className="flex items-center gap-2 flex-wrap mb-3">
        <span className={cn(
          'text-xs font-medium px-2.5 py-1 rounded-full',
          isPrescription
            ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400'
            : 'bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-400'
        )}>
          {isPrescription ? 'Prescription' : 'Report'}
        </span>
        {displayDate && (
          <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            {displayDate}
          </span>
        )}
      </div>

      {/* Title */}
      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50 leading-snug mb-2">
        {doc.title || (isPrescription ? 'Prescription' : 'Medical Report')}
      </h1>

      {/* Doctor */}
      {doc.doctor && (
        <div className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
          {doc.doctor}
        </div>
      )}
    </motion.div>
  )
}

// ── Raw text accordion ────────────────────────────────────────────────────────

function RawTextAccordion({ text }) {
  const [open, setOpen] = useState(false)
  if (!text) return null

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut', delay: 0.28 }}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
    >
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors duration-150"
        aria-expanded={open}
      >
        <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          View extracted text
        </span>
        <svg
          className={cn(
            'w-4 h-4 text-slate-400 transition-transform duration-200',
            open && 'rotate-180'
          )}
          fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="raw"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="border-t border-slate-100 dark:border-slate-800 px-5 py-4 max-h-72 overflow-y-auto">
              <pre className="text-xs text-slate-500 dark:text-slate-400 whitespace-pre-wrap font-mono leading-relaxed">
                {text}
              </pre>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function DocumentDetailPage() {
  const { id } = useParams()
  const router = useRouter()
  const [authLoading, setAuthLoading] = useState(true)
  const [doc, setDoc]         = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState(null)
  const [signedUrl, setSignedUrl] = useState(null)

  const fetchDocument = useCallback(async () => {
    setLoading(true)
    setError(null)

    const { data, error: fetchErr } = await supabase
      .from('documents')
      .select('id, title, doc_type, doctor, date, summary, raw_text, extracted_data, file_url, file_type, created_at')
      .eq('id', id)
      .single()

    if (fetchErr) {
      setError(fetchErr.code === 'PGRST116' ? 'Document not found.' : fetchErr.message)
    } else if (data) {
      setDoc(data)
      // Generate a 1-hour signed URL for the private storage bucket
      if (data.file_url) {
        const { data: urlData } = await supabase.storage
          .from('medical-docs')
          .createSignedUrl(data.file_url, 3600)
        if (urlData?.signedUrl) setSignedUrl(urlData.signedUrl)
      }
    }
    setLoading(false)
  }, [id])

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        router.replace('/login')
      } else {
        setAuthLoading(false)
        fetchDocument()
      }
    })
  }, [router, fetchDocument])

  // ── Auth spinner ───────────────────────────────────────────────────────────
  if (authLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <svg className="animate-spin h-8 w-8 text-sky-500" fill="none" viewBox="0 0 24 24" aria-hidden="true">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
        </svg>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 py-8 pb-16">
      <div className="max-w-2xl mx-auto">

        {/* Back button */}
        <button
          onClick={() => router.back()}
          className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 transition-colors duration-150 cursor-pointer mb-5"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>

        {/* Loading */}
        {loading && <PageSkeleton />}

        {/* Error / not found */}
        {!loading && error && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl p-8 text-center"
          >
            <svg className="w-10 h-10 text-red-300 dark:text-red-500 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
          </motion.div>
        )}

        {/* Content */}
        {!loading && !error && doc && (
          <div className="space-y-4">
            {/* Status banner — only when column exists */}
            {doc.status && doc.status !== 'completed' && (
              <StatusBanner status={doc.status} />
            )}

            {/* Header */}
            <DocHeader doc={doc} />

            {/* AI Summary */}
            {doc.summary && <DocumentSummary summary={doc.summary} />}

            {/* Structured extracted data */}
            {doc.extracted_data && (
              <DocumentStructuredData
                docType={doc.doc_type}
                extractedData={doc.extracted_data}
              />
            )}

            {/* File preview */}
            <DocumentPreview signedUrl={signedUrl} fileType={doc.file_type} />

            {/* Raw OCR text (collapsible) */}
            {doc.raw_text && <RawTextAccordion text={doc.raw_text} />}
          </div>
        )}

      </div>
    </main>
  )
}
