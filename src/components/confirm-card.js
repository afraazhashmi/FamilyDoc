'use client'

import { useMemo, useState } from 'react'
import { Banner, Button, Field, Icon, inputClass } from '@/components/ui'
import MedBadge from '@/components/med-badge'
import FrequencyPicker from '@/components/frequency-picker'
import { draftFromScan, describeDifference } from '@/lib/meds/drafts'
import { cn } from '@/lib/utils'

/**
 * The "is this right?" step for one medicine. Pass either a ready `draft` (typed entry) or a `scan`
 * (strip result, optionally with its `photoUrl`). Nothing is saved here: "Add" hands the finished
 * draft to the caller.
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
  const finished = () => ({ ...current, doseText, frequencyCode, foodRelation })

  return (
    <div className="space-y-5">
      <div className="flex gap-4">
        {photoUrl && <img src={photoUrl} alt="Your photo of the medicine strip" className="h-24 w-24 shrink-0 rounded-2xl border border-slate-200 object-cover dark:border-slate-700" />}
        <div className="min-w-0 space-y-2">
          <p className="text-xl font-bold leading-snug text-slate-900 dark:text-slate-50">{current.rawName}</p>
          {current.compositionText && <p className="text-slate-700 dark:text-slate-200">{current.compositionText}</p>}
          <MedBadge kind={current.badge} />
        </div>
      </div>

      {current.notes.map(n => (
        <Banner key={n} level="warn"><p>{n}</p></Banner>
      ))}

      {mismatch && (
        <fieldset className="space-y-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-inset ring-amber-300 dark:bg-amber-950 dark:ring-amber-800">
          <legend className="px-1 text-lg font-semibold text-amber-900 dark:text-amber-100">The strip and our list disagree. Which is right?</legend>
          <ul className="list-disc space-y-1 pl-5 text-amber-900 dark:text-amber-100">
            {scan.verification.differences.map(d => <li key={`${d.kind}-${d.name}`}>{describeDifference(d)}</li>)}
          </ul>
          {[
            { value: 'database', label: `Use our list's version (${scan.verification.brand.name})`, enabled: true },
            { value: 'printed', label: `Use what is printed on my strip${printedUsable ? '' : ' (some ingredients are not in our list)'}`, enabled: printedUsable },
          ].map(o => (
            <label
              key={o.value}
              className={cn(
                'flex min-h-12 items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-inset ring-amber-200 dark:bg-slate-900 dark:ring-amber-900',
                o.enabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
              )}
            >
              <input type="radio" name="choice" className="mt-1 h-5 w-5 accent-cyan-700" disabled={!o.enabled} checked={choice === o.value} onChange={() => setChoice(o.value)} />
              <span className="text-slate-900 dark:text-slate-50">{o.label}</span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Dose" htmlFor="dose" hint="For example: 1 tablet">
          <input id="dose" className={inputClass} value={doseText} onChange={e => setDoseText(e.target.value)} placeholder="1 tablet" maxLength={100} />
        </Field>
        <Field label="With food?" htmlFor="food">
          <select id="food" className={inputClass} value={foodRelation} onChange={e => setFoodRelation(e.target.value)}>
            <option value="">No instruction</option>
            <option value="before">Before food</option>
            <option value="after">After food</option>
            <option value="with">With food</option>
          </select>
        </Field>
      </div>

      <FrequencyPicker value={frequencyCode} onChange={setFrequencyCode} />

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {current.badge === 'generic' && onAddIngredient
          ? <Button variant="ghost" onClick={() => onAddIngredient(finished())}><Icon name="plus" /> Add another ingredient</Button>
          : <span />}
        <div className="flex gap-3">
          <Button variant="secondary" size="lg" onClick={onCancel}>Back</Button>
          <Button variant="go" size="lg" disabled={mismatch && !choice} onClick={() => onAdd(finished())}>
            <Icon name="check" /> Add this medicine
          </Button>
        </div>
      </div>
      {mismatch && !choice && <p className="text-sm text-slate-700 dark:text-slate-200">Choose which version is right to continue.</p>}
    </div>
  )
}
