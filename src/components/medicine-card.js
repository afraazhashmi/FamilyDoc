'use client'

import { useState } from 'react'
import { badgeForRow, describeSalts, frequencyLabel, reminderTimesFor } from '@/lib/meds/drafts'
import { friendlyDate } from '@/lib/ui-helpers'
import FrequencyPicker from '@/components/frequency-picker'
import MedBadge from '@/components/med-badge'
import { Button, Card, Icon, Switch, inputClass } from '@/components/ui'

const FOOD = { before: 'Before food', after: 'After food', with: 'With food' }

function Facts({ items }) {
  const shown = items.filter(([, value]) => value)
  if (shown.length === 0) return null
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      {shown.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-slate-600 dark:text-slate-300">{label}</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-50">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A medicine being taken now: what it is, how it is taken, and its reminder. */
export function MedicineCard({ med, schedule, busy, onStop, onReminders }) {
  const suggested = reminderTimesFor(med.id, schedule)
  const times = med.reminder_times?.length ? med.reminder_times : suggested
  const canRemind = times.length > 0

  return (
    <Card className="space-y-4 p-5">
      <div className="space-y-2">
        <h3 className="text-xl font-bold leading-snug text-slate-900 dark:text-slate-50">{med.raw_name}</h3>
        {med.salts?.length > 0 && <p className="text-slate-700 dark:text-slate-200">Contains {describeSalts(med.salts)}</p>}
        <MedBadge kind={badgeForRow(med)} />
      </div>

      <Facts items={[
        ['How often', frequencyLabel(med.frequency_code) || 'Not set'],
        ['Dose', med.dose_text],
        ['With food', FOOD[med.food_relation]],
        ['Until', med.end_date ? friendlyDate(med.end_date) : 'No end date'],
      ]} />

      <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
        <Switch
          checked={med.reminders_enabled}
          disabled={busy || (!canRemind && !med.reminders_enabled)}
          onChange={on => onReminders(med.id, on ? { times, enabled: true } : { enabled: false })}
          hint={!canRemind && !med.reminders_enabled ? 'Set how often to get reminder times.' : undefined}
        >
          <span className="inline-flex items-center gap-2"><Icon name="bell" className="h-5 w-5" /> Remind me</span>
        </Switch>
        {med.reminders_enabled && (
          <div className="space-y-2 pl-1">
            <div className="flex flex-wrap items-center gap-2">
              {times.map((t, i) => (
                <input
                  key={`${t}-${i}`} type="time" defaultValue={t} disabled={busy} aria-label={`Reminder time ${i + 1}`}
                  onBlur={e => {
                    if (!e.target.value || e.target.value === t) return
                    const next = [...times]
                    next[i] = e.target.value
                    onReminders(med.id, { times: [...new Set(next)].sort(), enabled: true })
                  }}
                  className={`${inputClass} w-40!`}
                />
              ))}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">These times are saved. Phone notifications will arrive in a later update.</p>
          </div>
        )}
      </div>

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => onStop(med)}>Mark as stopped</Button>
      </div>
    </Card>
  )
}

/** A medicine read from a prescription that the person has not confirmed yet. */
export function PendingCard({ med, busy, onConfirm, onDismiss }) {
  const [freq, setFreq] = useState(med.frequency_code ?? '')

  return (
    <Card className="space-y-4 p-5 ring-2 ring-inset ring-amber-300 dark:ring-amber-800">
      <div className="space-y-2">
        <h3 className="text-xl font-bold leading-snug text-slate-900 dark:text-slate-50">{med.raw_name}</h3>
        {med.salts?.length > 0 && <p className="text-slate-700 dark:text-slate-200">Contains {describeSalts(med.salts)}</p>}
        <MedBadge kind={badgeForRow(med)} />
      </div>
      <p className="text-slate-700 dark:text-slate-200">
        Read from a prescription dated {friendlyDate(med.start_date)}
        {med.duration_days ? ` for ${med.duration_days} days` : ', with no end date, so it would stay on the list until you mark it stopped'}.
        {med.brand_id ? '' : ' We could not match it to a medicine in our list.'}
      </p>
      <FrequencyPicker value={freq} onChange={setFreq} label="How often are you taking it?" />
      <div className="flex flex-wrap gap-3">
        <Button variant="go" size="lg" disabled={busy} onClick={() => onConfirm(med.id, freq && freq !== med.frequency_code ? { frequency_code: freq } : {})}>
          <Icon name="check" /> Yes, I&apos;m taking this
        </Button>
        <Button variant="ghost" size="lg" disabled={busy} onClick={() => onDismiss(med)}>Not this one</Button>
      </div>
    </Card>
  )
}
