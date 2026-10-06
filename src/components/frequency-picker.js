'use client'

import { useId, useState } from 'react'
import { SLOT_NAMES } from '@/lib/meds/frequency'
import {
  FREQUENCY_OPTIONS, frequencyLabel, optionForCode, slotsFromCode, slotsToCode,
} from '@/lib/meds/drafts'
import { inputClass } from '@/components/ui'

const SLOT_LABELS = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night' }

/**
 * "How often" in plain words. `value` is the stored code ('' | 'BD' | '1-0-0-1'…) and `onChange`
 * receives a code, so the rest of the app is unchanged; the person only ever sees words.
 */
export default function FrequencyPicker({ value, onChange, label = 'How often' }) {
  const id = useId()
  // The dropdown can say "choose the times" while no time is ticked yet (the code is still empty).
  const [custom, setCustom] = useState(optionForCode(value) === 'custom')
  const choice = custom ? 'custom' : optionForCode(value)
  const slots = slotsFromCode(value)

  function pick(next) {
    if (next === 'custom') {
      setCustom(true)
      onChange(slotsToCode(slots))
    } else {
      setCustom(false)
      onChange(next)
    }
  }

  function toggle(slot) {
    const next = slots.includes(slot) ? slots.filter(s => s !== slot) : [...slots, slot]
    onChange(slotsToCode(next))
  }

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block font-medium text-slate-800 dark:text-slate-100">{label}</label>
      <select id={id} className={inputClass} value={choice} onChange={e => pick(e.target.value)}>
        {FREQUENCY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>

      {choice === 'custom' && (
        <fieldset className="flex flex-wrap gap-x-5 gap-y-1 pt-1">
          <legend className="sr-only">Times of day</legend>
          {SLOT_NAMES.map(s => (
            <label key={s} className="flex min-h-11 items-center gap-2 text-base text-slate-800 dark:text-slate-100 cursor-pointer">
              <input type="checkbox" className="h-5 w-5 accent-cyan-700" checked={slots.includes(s)} onChange={() => toggle(s)} />
              {SLOT_LABELS[s]}
            </label>
          ))}
        </fieldset>
      )}

      {value && <p className="text-sm text-slate-600 dark:text-slate-300">{frequencyLabel(value)}</p>}
    </div>
  )
}
