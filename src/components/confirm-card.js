'use client'

import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Badge, CARD, BTN_PRIMARY, BTN_GHOST, INPUT } from '@/components/med-ui'
import FrequencyPicker from '@/components/frequency-picker'
import { draftFromScan, describeDifference } from '@/lib/meds/drafts'

/**
 * Confirmation card for one medicine. Pass either a ready `draft` (typed entry)
 * or a `scan` (strip result, optionally with its `photoUrl`). Nothing is saved
 * here: "Add to tray" hands the finished draft to the page.
 */
export default function ConfirmCard({ draft, scan, localId, photoUrl, onAdd, onCancel, onAddIngredient }) {
  // A mismatch has no default: the user must say which version is right before it can be added.
  const [choice, setChoice] = useState(null)
  const [doseText, setDoseText] = useState(draft?.doseText ?? '')
  const [frequencyCode, setFrequencyCode] = useState(draft?.frequencyCode ?? '')
  const [foodRelation, setFoodRelation] = useState(draft?.foodRelation ?? '')

  const mismatch = scan?.verification.outcome === 'mismatch'
  const current = useMemo(
    () => (scan ? draftFromScan(scan, { choice: choice ?? 'database', localId }) : draft),
    [scan, draft, choice, localId]
  )
  if (!current) return null

  const printedUsable = mismatch && scan.verification.usableSalts.length > 0 && scan.verification.excludedSalts.length === 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className={`${CARD} p-4 space-y-4`}
    >
      <div className="flex gap-3">
        {photoUrl && <img src={photoUrl} alt="Photo of the medicine strip" className="w-20 h-20 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700" />}
        <div className="min-w-0 space-y-1">
          <p className="font-semibold text-slate-900 dark:text-slate-50 truncate">{current.rawName}</p>
          <Badge kind={current.badge} />
          {current.compositionText && (
            <p className="text-sm text-slate-600 dark:text-slate-300">{current.compositionText}</p>
          )}
        </div>
      </div>

      {current.notes.map(n => (
        <p key={n} className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 rounded-lg px-3 py-2">{n}</p>
      ))}

      {mismatch && (
        <fieldset className="space-y-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-900/10 p-3">
          <legend className="px-1 text-sm font-medium text-amber-800 dark:text-amber-300">The strip and the database disagree</legend>
          <ul className="text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 space-y-0.5">
            {scan.verification.differences.map(d => <li key={`${d.kind}-${d.name}`}>{describeDifference(d)}</li>)}
          </ul>
          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <input type="radio" name="choice" checked={choice === 'database'} onChange={() => setChoice('database')} className="mt-1" />
            <span>Use the database version <span className="text-slate-500">({scan.verification.brand.name})</span></span>
          </label>
          <label className={`flex items-start gap-2 text-sm ${printedUsable ? 'cursor-pointer' : 'opacity-50'}`}>
            <input type="radio" name="choice" disabled={!printedUsable} checked={choice === 'printed'} onChange={() => setChoice('printed')} className="mt-1" />
            <span>Use what is printed on my strip{!printedUsable && ' (some ingredients are not in our database)'}</span>
          </label>
        </fieldset>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 space-y-1">
          Dose
          <input className={INPUT} value={doseText} onChange={e => setDoseText(e.target.value)} placeholder="1 tablet" maxLength={100} />
        </label>
        <FrequencyPicker
          value={frequencyCode} onChange={setFrequencyCode}
          labelClass="text-xs font-medium text-slate-500 dark:text-slate-400"
        />
        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 space-y-1">
          With food
          <select className={INPUT} value={foodRelation} onChange={e => setFoodRelation(e.target.value)}>
            <option value="">No instruction</option>
            <option value="before">Before food</option>
            <option value="after">After food</option>
            <option value="with">With food</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {current.badge === 'generic' && onAddIngredient
          ? <button type="button" className={BTN_GHOST} onClick={() => onAddIngredient({ ...current, doseText, frequencyCode, foodRelation })}>+ Add another ingredient</button>
          : <span />}
        <div className="flex gap-2">
          <button type="button" className={BTN_GHOST} onClick={onCancel}>Cancel</button>
          <button
            type="button" className={BTN_PRIMARY} disabled={mismatch && !choice}
            onClick={() => onAdd({ ...current, doseText, frequencyCode, foodRelation })}
          >
            Add to tray
          </button>
        </div>
      </div>
    </motion.div>
  )
}
