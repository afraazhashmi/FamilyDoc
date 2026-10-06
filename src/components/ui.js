'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { cn } from '@/lib/utils'
import { initialsOf, avatarToneIndex } from '@/lib/ui-helpers'

/**
 * FamilyDoc's shared building blocks. Every screen is made from these so buttons, cards, badges and
 * dialogs look and behave the same everywhere: 44px touch targets, 4.5:1 text contrast, a visible
 * focus ring (see globals.css), and no meaning carried by colour alone.
 */

// ── Icons ────────────────────────────────────────────────────────────────────

const ICONS = {
  heart: 'M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z',
  plus: 'M12 4v16m8-8H4',
  search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
  upload: 'M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M16 8l-4-4m0 0L8 8m4-4v12',
  pill: 'M10.5 20.5l-7-7a4.95 4.95 0 117-7l7 7a4.95 4.95 0 11-7 7zM8.5 8.5l7 7',
  file: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  bell: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  check: 'M5 13l4 4L19 7',
  alert: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  info: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  x: 'M6 18L18 6M6 6l12 12',
  chevronLeft: 'M15 19l-7-7 7-7',
  chevronRight: 'M9 5l7 7-7 7',
  chevronDown: 'M19 9l-7 7-7-7',
  users: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  trash: 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  sun: 'M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z',
  moon: 'M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z',
  monitor: 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  logout: 'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1',
  home: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  shield: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
}
const CAMERA = ['M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z', 'M15 13a3 3 0 11-6 0 3 3 0 016 0z']

export function Icon({ name, className = 'w-5 h-5', strokeWidth }) {
  const paths = name === 'camera' ? CAMERA : [ICONS[name] ?? ICONS.info]
  // The "more" icon is three zero-length strokes, so it needs a heavy stroke to read as dots.
  const weight = strokeWidth ?? (name === 'more' ? 3.6 : 1.9)
  return (
    <svg className={cn('shrink-0', className)} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      {paths.map(d => <path key={d} strokeLinecap="round" strokeLinejoin="round" strokeWidth={weight} d={d} />)}
    </svg>
  )
}

export function Spinner({ className = 'w-5 h-5' }) {
  return (
    <svg className={cn('animate-spin shrink-0', className)} fill="none" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
    </svg>
  )
}

// ── Buttons ──────────────────────────────────────────────────────────────────

const BUTTON_BASE = 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-colors duration-200 cursor-pointer select-none disabled:opacity-60 disabled:cursor-not-allowed'
const BUTTON_SIZE = { sm: 'min-h-10 px-3 text-sm', md: 'min-h-11 px-4 text-base', lg: 'min-h-12 px-5 text-base' }
const BUTTON_VARIANT = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-slate-950 dark:hover:bg-brand-300',
  go: 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-400 dark:text-slate-950 dark:hover:bg-emerald-300',
  secondary: 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700 dark:hover:bg-slate-800',
  ghost: 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800',
  danger: 'bg-red-700 text-white hover:bg-red-800 dark:bg-red-400 dark:text-slate-950 dark:hover:bg-red-300',
}

/** `as` lets a button render as a link (pass `href`) while keeping the same look. */
export function Button({ as: Tag = 'button', variant = 'primary', size = 'md', loading = false, className, children, ...props }) {
  const isButton = Tag === 'button'
  return (
    <Tag
      {...(isButton ? { type: props.type ?? 'button', disabled: props.disabled || loading } : {})}
      {...props}
      className={cn(BUTTON_BASE, BUTTON_SIZE[size], BUTTON_VARIANT[variant], className)}
    >
      {loading && <Spinner className="w-4 h-4" />}
      {children}
    </Tag>
  )
}

/** Icon-only button: always give it a `label` (it becomes the accessible name). 44px target. */
export function IconButton({ label, icon, className, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cn('inline-flex items-center justify-center w-11 h-11 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-50 transition-colors duration-200 cursor-pointer disabled:opacity-50', className)}
    >
      <Icon name={icon} />
    </button>
  )
}

// ── Surfaces ─────────────────────────────────────────────────────────────────

export function Card({ as: Tag = 'div', className, children, ...props }) {
  return (
    <Tag {...props} className={cn('bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm', className)}>
      {children}
    </Tag>
  )
}

const TONE = {
  info: 'bg-cyan-50 text-cyan-900 ring-cyan-200 dark:bg-cyan-950 dark:text-cyan-100 dark:ring-cyan-800',
  good: 'bg-emerald-50 text-emerald-900 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-100 dark:ring-emerald-800',
  warn: 'bg-amber-50 text-amber-900 ring-amber-300 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-800',
  alert: 'bg-red-50 text-red-900 ring-red-300 dark:bg-red-950 dark:text-red-100 dark:ring-red-800',
  neutral: 'bg-slate-100 text-slate-700 ring-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700',
}

/** A small status label. Always pair colour with words (and an icon) so it never relies on colour alone. */
export function Badge({ tone = 'neutral', icon, children, className }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-medium ring-1 ring-inset', TONE[tone], className)}>
      {icon && <Icon name={icon} className="w-4 h-4" strokeWidth={2.2} />}
      {children}
    </span>
  )
}

const SEVERITY = {
  major: { tone: 'alert', text: 'Important' },
  moderate: { tone: 'warn', text: 'Worth checking' },
  minor: { tone: 'info', text: 'Minor' },
  info: { tone: 'neutral', text: 'Note' },
}

/** Severity in words (never colour alone). */
export function SeverityLabel({ severity }) {
  const s = SEVERITY[severity] ?? SEVERITY.info
  return <Badge tone={s.tone}>{s.text}</Badge>
}

const BANNER = {
  none: { tone: 'good', icon: 'check' },
  note: { tone: 'info', icon: 'info' },
  warn: { tone: 'warn', icon: 'alert' },
  alert: { tone: 'alert', icon: 'alert' },
}

export function Banner({ level = 'note', title, children, className }) {
  const { tone, icon } = BANNER[level] ?? BANNER.note
  return (
    <div role={level === 'alert' || level === 'warn' ? 'alert' : 'status'} className={cn('rounded-2xl p-4 ring-1 ring-inset flex gap-3', TONE[tone], className)}>
      <Icon name={icon} className="w-6 h-6 mt-0.5" />
      <div className="min-w-0 space-y-1">
        {title && <p className="font-semibold text-lg leading-snug">{title}</p>}
        {children}
      </div>
    </div>
  )
}

const AVATAR_TONES = ['bg-cyan-700', 'bg-emerald-700', 'bg-violet-700', 'bg-amber-700', 'bg-rose-700', 'bg-indigo-700']
const AVATAR_SIZE = { sm: 'w-9 h-9 text-sm', md: 'w-12 h-12 text-lg', lg: 'w-16 h-16 text-2xl' }

export function Avatar({ name, src, size = 'md', className }) {
  if (src) {
    return <img src={src} alt="" className={cn('rounded-full object-cover shrink-0', AVATAR_SIZE[size], className)} />
  }
  return (
    <span
      aria-hidden="true"
      className={cn('rounded-full inline-flex items-center justify-center text-white font-semibold shrink-0 select-none', AVATAR_TONES[avatarToneIndex(name)], AVATAR_SIZE[size], className)}
    >
      {initialsOf(name)}
    </span>
  )
}

export function EmptyState({ icon = 'info', title, children, action, className }) {
  return (
    <Card className={cn('p-8 text-center', className)}>
      <div className="w-14 h-14 rounded-2xl bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-300 flex items-center justify-center mx-auto mb-4">
        <Icon name={icon} className="w-7 h-7" />
      </div>
      <p className="text-lg font-semibold text-slate-900 dark:text-slate-50">{title}</p>
      {children && <p className="mt-1 text-slate-600 dark:text-slate-300">{children}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </Card>
  )
}

// ── Forms ────────────────────────────────────────────────────────────────────

export const inputClass = 'w-full min-h-12 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 placeholder:text-slate-500 hover:border-slate-400 focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-500/40 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:placeholder:text-slate-400 dark:hover:border-slate-600'

/** A labelled form field: the label is always visible (not just a placeholder), errors sit under the input. */
export function Field({ label, hint, error, htmlFor, children, className }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={htmlFor} className="block font-medium text-slate-800 dark:text-slate-100">{label}</label>
      {children}
      {hint && !error && <p className="text-sm text-slate-600 dark:text-slate-300">{hint}</p>}
      {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>}
    </div>
  )
}

/** An on/off switch with its label beside it; the whole row is the tap target. */
export function Switch({ checked, onChange, children, disabled, hint }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group flex min-h-11 w-full items-center gap-3 rounded-xl text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
    >
      <span className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200', checked ? 'bg-emerald-700 dark:bg-emerald-400' : 'bg-slate-400 dark:bg-slate-600')}>
        <span className={cn('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all duration-200 dark:bg-slate-950', checked ? 'left-[1.375rem] dark:bg-slate-950' : 'left-0.5')} />
      </span>
      <span className="min-w-0">
        <span className="block font-medium text-slate-900 dark:text-slate-50">{children}</span>
        {hint && <span className="block text-sm text-slate-600 dark:text-slate-300">{hint}</span>}
      </span>
    </button>
  )
}

// ── Sheet (bottom sheet on phones, dialog on larger screens) ─────────────────

export function Sheet({ open, onClose, title, children, footer }) {
  const panel = useRef(null)

  useEffect(() => {
    if (!open) return
    const onKey = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            key="panel"
            ref={panel}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="relative w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-xl focus:outline-none"
          >
            <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">{title}</h2>
              <IconButton label="Close" icon="x" onClick={onClose} />
            </div>
            <div className="px-5 pb-5 overflow-y-auto space-y-4">{children}</div>
            {footer && <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

// ── Toast ────────────────────────────────────────────────────────────────────

/** `const { toast, show } = useToast()`; render `{toast}` once on the page and call `show('Saved')`. */
export function useToast() {
  const [message, setMessage] = useState(null)
  const timer = useRef(null)
  const show = useCallback(text => {
    setMessage(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(null), 3500)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])

  const toast = (
    <AnimatePresence>
      {message && (
        <motion.div
          key="toast"
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.2 }}
          role="status" aria-live="polite"
          className="fixed bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[calc(100vw-2rem)] flex items-center gap-2 rounded-2xl bg-slate-900 text-white dark:bg-slate-50 dark:text-slate-900 px-5 py-3 font-medium shadow-lg"
        >
          <Icon name="check" className="w-5 h-5 text-emerald-300 dark:text-emerald-700" strokeWidth={2.5} />
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  )
  return { toast, show }
}
