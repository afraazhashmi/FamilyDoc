'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

export default function DocumentPreview({ signedUrl, fileType }) {
  const [loaded, setLoaded] = useState(false)
  const isPDF = fileType === 'application/pdf'

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut', delay: 0.22 }}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">File Preview</h2>
        {signedUrl && (
          <a
            href={signedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 transition-colors duration-150"
          >
            Open in new tab
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          </a>
        )}
      </div>

      {/* Content */}
      {!signedUrl ? (
        <div className="flex flex-col items-center gap-2 py-14">
          <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
            <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">File not available</p>
        </div>
      ) : isPDF ? (
        <div className="relative">
          {/* Loading overlay */}
          {!loaded && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-50 dark:bg-slate-800/60 z-10 h-[480px]">
              <svg className="w-6 h-6 animate-spin text-sky-500" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            </div>
          )}
          <iframe
            src={signedUrl}
            title="PDF Preview"
            className="w-full h-[480px] sm:h-[680px]"
            onLoad={() => setLoaded(true)}
          />
        </div>
      ) : (
        <div className="p-4">
          {/* Image placeholder while loading */}
          {!loaded && (
            <div className="w-full h-64 bg-slate-100 dark:bg-slate-800 rounded-xl animate-pulse" />
          )}
          <img
            src={signedUrl}
            alt="Document"
            className={cn(
              'w-full rounded-xl object-contain max-h-[600px]',
              !loaded && 'hidden'
            )}
            onLoad={() => setLoaded(true)}
          />
        </div>
      )}
    </motion.div>
  )
}
