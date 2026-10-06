'use client'

import { useState } from 'react'
import { SLOT_NAMES } from '@/lib/meds/frequency'
import {
  FREQUENCY_OPTIONS, frequencyLabel, optionForCode, slotsFromCode, slotsToCode,
} from '@/lib/meds/drafts'
import { INPUT } from '@/components/med-ui'

const SLOT_LABELS = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', night: 'Night' }

/**
 * "How often" in plain words. `value` is the stored code ('' | 'BD' | '1-0-0-1'…) and `onChange`
 * receives a code, so the rest of the app is unchanged; the person only ever sees words.
 */
export default function FrequencyPicker({ value, onChange, label = 'How often', labelClass = '' }) {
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
    <div className={`space-y-2 ${labelClass}`}>
      <label className="block space-y-1">
        <span>{label}</span>
        <select className={INPUT} value={choice} onChange={e => pick(e.target.value)}>
          {FREQUENCY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>

      {choice === 'custom' && (
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
          <legend className="sr-only">Times of day</legend>
          {SLOT_NAMES.map(s => (
            <label key={s} className="flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-200">
              <input type="checkbox" checked={slots.includes(s)} onChange={() => toggle(s)} />
              {SLOT_LABELS[s]}
            </label>
          ))}
        </fieldset>
      )}

      {value && <span className="block text-slate-400">{frequencyLabel(value)}</span>}
    </div>
  )
}
