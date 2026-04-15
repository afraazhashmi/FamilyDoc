'use client'

import { cn } from '@/lib/utils'

export default function SearchBar({
  value,
  onChange,
  isSearching = false,
  placeholder = 'Search medical documents…',
}) {
  return (
    <div className="relative">
      {/* Search icon or spinner */}
      <div
        className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      >
        {isSearching ? (
          <svg className="w-4 h-4 text-sky-500 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
          </svg>
        ) : (
          <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        )}
      </div>

      {/* Input */}
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode="search"
        aria-label="Search medical documents"
        className={cn(
          'w-full h-12 pl-10 pr-10 rounded-xl border text-sm',
          'bg-white dark:bg-slate-900',
          'border-slate-200 dark:border-slate-800',
          'text-slate-900 dark:text-slate-50',
          'placeholder:text-slate-400 dark:placeholder:text-slate-500',
          'focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent',
          'transition-all duration-200'
        )}
      />

      {/* Clear button */}
      {value && (
        <button
          onClick={() => onChange('')}
          className={cn(
            'absolute right-3 top-1/2 -translate-y-1/2',
            'w-6 h-6 flex items-center justify-center rounded-md',
            'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200',
            'hover:bg-slate-100 dark:hover:bg-slate-800',
            'transition-colors duration-150 cursor-pointer'
          )}
          aria-label="Clear search"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  )
}
