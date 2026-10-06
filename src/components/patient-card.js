'use client'

import { useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

const AVATAR_GRADIENTS = [
  'from-sky-400 to-teal-500',
  'from-violet-400 to-purple-500',
  'from-rose-400 to-pink-500',
  'from-amber-400 to-orange-500',
  'from-emerald-400 to-green-500',
]

function getGradient(name) {
  return AVATAR_GRADIENTS[name.charCodeAt(0) % AVATAR_GRADIENTS.length]
}

export default function PatientCard({ patient, index, onSelect, isSelected, onDelete }) {
  const [isConfirming, setIsConfirming] = useState(false)
  const { name, relation, avatar_url } = patient
  const selectable = typeof onSelect === 'function'

  function handleDeleteClick(e) {
    e.stopPropagation()
    setIsConfirming(true)
  }

  function handleCancelDelete(e) {
    e.stopPropagation()
    setIsConfirming(false)
  }

  function handleConfirmDelete(e) {
    e.stopPropagation()
    setIsConfirming(false)
    onDelete?.(patient.id)
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.06, ease: 'easeOut' }}
      onClick={selectable ? onSelect : undefined}
      role={selectable ? 'button' : undefined}
      tabIndex={selectable ? 0 : undefined}
      onKeyDown={selectable ? (e) => e.key === 'Enter' && onSelect() : undefined}
      aria-pressed={selectable ? isSelected : undefined}
      className={cn(
        'bg-white dark:bg-slate-900 rounded-2xl border p-4 flex items-center gap-4 shadow-sm transition-all duration-200',
        selectable
          ? 'cursor-pointer hover:shadow-md'
          : 'cursor-default hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700',
        isSelected
          ? 'border-sky-500 dark:border-sky-500 ring-2 ring-sky-500/20 dark:ring-sky-500/20'
          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
      )}
    >
      {/* Avatar */}
      {avatar_url ? (
        <div className="w-12 h-12 rounded-full overflow-hidden shrink-0 ring-2 ring-slate-100 dark:ring-slate-800">
          <img src={avatar_url} alt={name} className="w-full h-full object-cover" />
        </div>
      ) : (
        <div
          className={cn(
            'w-12 h-12 rounded-full flex items-center justify-center shrink-0',
            'bg-linear-to-br text-white font-semibold text-lg select-none',
            getGradient(name)
          )}
        >
          {name[0].toUpperCase()}
        </div>
      )}

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-slate-900 dark:text-slate-50 truncate">{name}</p>
        {relation ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 truncate">{relation}</p>
        ) : (
          <p className="text-sm text-slate-400 dark:text-slate-600 truncate italic">No relation set</p>
        )}
      </div>

      <Link
        href={`/patients/${patient.id}/meds`}
        onClick={(e) => e.stopPropagation()}
        className="shrink-0 text-xs font-medium text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-900/20 hover:bg-sky-100 dark:hover:bg-sky-900/30 px-2.5 py-1 rounded-lg transition-colors duration-150"
      >
        Medicines
      </Link>

      {/* Right indicator */}
      {isConfirming ? (
        /* Inline delete confirmation */
        <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={handleCancelDelete}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirmDelete}
            className="text-xs font-medium text-white bg-red-500 hover:bg-red-600 px-2.5 py-1 rounded-lg transition-colors duration-150 cursor-pointer"
          >
            Delete
          </button>
        </div>
      ) : isSelected ? (
        /* Checkmark when selected */
        <div className="flex items-center gap-2 shrink-0">
          {onDelete && (
            <button
              onClick={handleDeleteClick}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-300 dark:text-slate-600 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 active:text-red-500 transition-colors duration-150 cursor-pointer"
              aria-label={`Delete ${name}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          )}
          <div className="w-6 h-6 rounded-full bg-sky-500 flex items-center justify-center">
            <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        </div>
      ) : (
        /* Trash + chevron when unselected */
        <div className="flex items-center gap-1 shrink-0">
          {onDelete && (
            <button
              onClick={handleDeleteClick}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-300 dark:text-slate-600 hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 active:text-red-500 transition-colors duration-150 cursor-pointer"
              aria-label={`Delete ${name}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          )}
          <svg
            className="w-4 h-4 text-slate-400 shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </div>
      )}
    </motion.div>
  )
}
