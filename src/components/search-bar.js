'use client'

import { Icon, IconButton, Spinner, inputClass } from '@/components/ui'
import { cn } from '@/lib/utils'

export default function SearchBar({ value, onChange, isSearching = false, placeholder = 'Search these documents' }) {
  return (
    <div className="relative">
      {isSearching
        ? <Spinner className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-700 dark:text-brand-300" />
        : <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />}
      <input
        type="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode="search"
        aria-label="Search documents"
        className={cn(inputClass, 'pl-12 pr-12')}
      />
      {value && (
        <IconButton label="Clear search" icon="x" onClick={() => onChange('')} className="absolute right-1 top-1/2 -translate-y-1/2" />
      )}
    </div>
  )
}
