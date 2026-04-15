'use client'

import { motion } from 'framer-motion'

export default function DocumentSummary({ summary }) {
  if (!summary) return null

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut', delay: 0.08 }}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm"
    >
      <div className="flex items-center gap-2 mb-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">Summary</h2>
        <span className="text-[10px] font-bold bg-sky-100 dark:bg-sky-900/40 text-sky-600 dark:text-sky-400 px-1.5 py-0.5 rounded-md tracking-wide">
          AI
        </span>
      </div>
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{summary}</p>
    </motion.div>
  )
}
