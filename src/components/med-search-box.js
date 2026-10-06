'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { searchMedicines } from '@/lib/meds-client'
import { INPUT } from '@/components/med-ui'

/** Debounced medicine/ingredient search. Calls onPick with a suggestion, or { kind: 'text', label } for free text. */
export default function MedSearchBox({ onPick, placeholder = 'Type a medicine or ingredient…', disabled }) {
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
      <input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls="med-suggestions"
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `med-option-${active}` : undefined}
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        // The old highlight pointed at a row of the previous results, so Enter could pick a stale one.
        onChange={e => { setText(e.target.value); setActive(-1); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        className={INPUT}
      />
      {open && showFreeText && (
        <ul
          id="med-suggestions"
          role="listbox"
          className="absolute z-20 mt-1 w-full max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg"
        >
          {loading && rows.length === 1 && <li className="px-3 py-2 text-sm text-slate-400">Searching…</li>}
          {error && <li className="px-3 py-2 text-sm text-red-500">{error}</li>}
          {rows.map((row, i) => (
            <li
              key={row.key}
              id={`med-option-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={e => { e.preventDefault(); pick(row) }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                'px-3 py-2 cursor-pointer text-sm',
                i === active ? 'bg-sky-50 dark:bg-sky-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
              )}
            >
              {row.kind === 'text' ? (
                <span className="text-slate-500 dark:text-slate-400">
                  Can&apos;t find it? Add <span className="font-medium text-slate-700 dark:text-slate-200">&ldquo;{row.label}&rdquo;</span> as not identified
                </span>
              ) : (
                <>
                  <span className="font-medium text-slate-900 dark:text-slate-50">{row.label}</span>
                  {row.kind === 'salt' && <span className="ml-2 text-xs text-sky-600 dark:text-sky-400">generic</span>}
                  {row.kind === 'brand' && row.detail && (
                    <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">{row.detail}</span>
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
