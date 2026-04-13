'use client'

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

export default function PatientCard({ patient, index, onSelect, isSelected }) {
  const { name, relation, avatar_url } = patient
  const selectable = typeof onSelect === 'function'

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

      {/* Right indicator: checkmark if selected, chevron otherwise */}
      {isSelected ? (
        <div className="w-6 h-6 rounded-full bg-sky-500 flex items-center justify-center shrink-0">
          <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
          </svg>
        </div>
      ) : (
        <svg
          className="w-4 h-4 text-slate-400 shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
      )}
    </motion.div>
  )
}
