'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { searchMedicines } from '@/lib/meds-client'
import { Icon, Spinner, inputClass } from '@/components/ui'

/** Debounced medicine/ingredient search. Calls onPick with a suggestion, or { kind: 'text', label } for free text. */
export default function MedSearchBox({ onPick, placeholder = 'Type a medicine name…', disabled, autoFocus }) {
  const [text, setText] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [active, setActive] = useState(-1)
  const latest = useRef(0)

  useEffect(() => {
    const q = text.trim()
    if (q.length < 2) {
      setResults([])
      setLoading(false)
      return
    }
    const id = ++latest.current
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const { results: found } = await searchMedicines(q)
        if (id === latest.current) { setResults(found); setError(''); setActive(-1) }
      } catch (err) {
        if (id === latest.current) setError(err.message)
      } finally {
        if (id === latest.current) setLoading(false)
      }
    }, 200)
    return () => clearTimeout(timer)
  }, [text])

  const showFreeText = text.trim().length >= 2
  const rows = [...results, ...(showFreeText ? [{ kind: 'text', key: 'text', label: text.trim() }] : [])]

  function pick(row) {
    onPick(row)
    setText('')
    setResults([])
    setOpen(false)
    setActive(-1)
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(i => Math.min(i + 1, rows.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter' && active >= 0 && rows[active]) { e.preventDefault(); pick(rows[active]) }
    else if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="relative">
      <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-500" />
      {loading && <Spinner className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-700 dark:text-brand-300" />}
      <input
        type="text"
        role="combobox"
        aria-label="Search for a medicine"
        aria-expanded={open}
        aria-controls="med-suggestions"
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `med-option-${active}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        // The old highlight pointed at a row of the previous results, so Enter could pick a stale one.
        onChange={e => { setText(e.target.value); setActive(-1); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        className={cn(inputClass, 'pl-12')}
      />
      {open && showFreeText && (
        <ul
          id="med-suggestions"
          role="listbox"
          className="absolute z-20 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {error && <li className="px-4 py-3 font-medium text-red-800 dark:text-red-200">{error}</li>}
          {rows.map((row, i) => (
            <li
              key={row.key}
              id={`med-option-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={e => { e.preventDefault(); pick(row) }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                'min-h-12 cursor-pointer px-4 py-2.5 border-b border-slate-100 last:border-0 dark:border-slate-800',
                i === active ? 'bg-brand-50 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
              )}
            >
              {row.kind === 'text' ? (
                <span className="text-slate-700 dark:text-slate-200">
                  Can&apos;t find it? Add <span className="font-semibold">&ldquo;{row.label}&rdquo;</span> anyway
                  <span className="block text-sm text-slate-600 dark:text-slate-300">It will not be included in the checks.</span>
                </span>
              ) : (
                <>
                  <span className="font-semibold text-slate-900 dark:text-slate-50">{row.label}</span>
                  {row.kind === 'salt' && <span className="ml-2 text-sm font-medium text-brand-800 dark:text-brand-300">ingredient only</span>}
                  {row.kind === 'brand' && row.detail && (
                    <span className="block truncate text-sm text-slate-600 dark:text-slate-300">{row.detail}</span>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
