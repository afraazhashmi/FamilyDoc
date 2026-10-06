'use client'

import { useEffect, useState } from 'react'
import { Icon } from '@/components/ui'

const ORDER = ['system', 'light', 'dark']
const LABEL = { system: 'Match my device', light: 'Light', dark: 'Dark' }
const ICON = { system: 'monitor', light: 'sun', dark: 'moon' }

function apply(choice) {
  const dark = choice === 'dark' || (choice === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
}

/** Cycles Match my device → Light → Dark. The choice is remembered on this device. */
export default function ThemeToggle() {
  const [choice, setChoice] = useState('system')

  useEffect(() => {
    try { setChoice(localStorage.getItem('theme') ?? 'system') } catch { /* private mode: stay on system */ }
  }, [])

  // While following the device, react when the device switches between light and dark.
  useEffect(() => {
    if (choice !== 'system') return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => apply('system')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [choice])

  function next() {
    const following = ORDER[(ORDER.indexOf(choice) + 1) % ORDER.length]
    setChoice(following)
    try { localStorage.setItem('theme', following) } catch { /* not saved, still applied */ }
    apply(following)
  }

  return (
    <button
      type="button"
      onClick={next}
      title={`Appearance: ${LABEL[choice]}. Tap to change.`}
      aria-label={`Appearance: ${LABEL[choice]}. Tap to change.`}
      className="inline-flex items-center gap-2 min-h-11 px-3 rounded-xl text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors duration-200 cursor-pointer"
    >
      <Icon name={ICON[choice]} />
      <span className="hidden sm:inline text-sm font-medium">{LABEL[choice]}</span>
    </button>
  )
}
