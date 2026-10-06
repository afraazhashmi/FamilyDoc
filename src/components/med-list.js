'use client'

import { useState } from 'react'
import { Badge, CARD, BTN_PRIMARY, BTN_GHOST, INPUT } from '@/components/med-ui'
import { badgeForRow, describeFrequency, describeSalts, reminderTimesFor } from '@/lib/meds/drafts'

const FREQ_CODES = ['OD', 'BD', 'TDS', 'QID', 'HS', 'SOS', '1-0-1', '1-1-1']

function Row({ med, schedule, busy, onStop, onReminders, children }) {
  const suggested = reminderTimesFor(med.id, schedule)
  const times = med.reminder_times?.length ? med.reminder_times : suggested
  const canRemind = med.status === 'active' && times.length > 0

  return (
    <li className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-50 truncate">{med.raw_name}</p>
          <Badge kind={badgeForRow(med)} />
          {med.salts?.length > 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{describeSalts(med.salts)}</p>
          )}
          {med.status === 'pending' && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Read from a prescription dated {med.start_date}{med.duration_days ? ` for ${med.duration_days} days` : ', with no end date, so it would stay active until you stop it'}.
              {med.brand_id ? '' : ' Not matched to a brand.'}
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {[med.dose_text, med.frequency_code && `${med.frequency_code} (${describeFrequency(med.frequency_code).text})`,
              med.end_date && `until ${med.end_date}`].filter(Boolean).join(' · ') || 'No dose or frequency entered'}
          </p>
        </div>
        <button type="button" className={BTN_GHOST} disabled={busy} onClick={() => onStop(med.id)}>Stop</button>
      </div>

      {children}

      {med.status === 'active' && (
        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox" checked={med.reminders_enabled} disabled={busy || (!canRemind && !med.reminders_enabled)}
              onChange={e => onReminders(med.id, e.target.checked ? { times, enabled: true } : { enabled: false })}
            />
            Remind me
            {!canRemind && !med.reminders_enabled && <span className="text-xs text-slate-400">(add a frequency to get times)</span>}
          </label>
          {med.reminders_enabled && (
            <div className="flex flex-wrap gap-2 items-center">
              {times.map((t, i) => (
                <input
                  key={`${t}-${i}`} type="time" defaultValue={t} disabled={busy}
                  onBlur={e => {
                    if (!e.target.value || e.target.value === t) return
                    const next = [...times]
                    next[i] = e.target.value
                    onReminders(med.id, { times: [...new Set(next)].sort(), enabled: true })
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-sm"
                />
              ))}
              <span className="text-xs text-slate-400">Times are saved. Notifications arrive in a later update.</span>
            </div>
          )}
        </div>
      )}
    </li>
  )
}

function PendingExtras({ med, busy, onConfirm }) {
  const [freq, setFreq] = useState(med.frequency_code ?? '')
  const ok = describeFrequency(freq).ok
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input className={`${INPUT} max-w-[10rem]`} list="pending-freq" value={freq} onChange={e => setFreq(e.target.value)} placeholder="How often" aria-label={`How often for ${med.raw_name}`} />
      <datalist id="pending-freq">{FREQ_CODES.map(c => <option key={c} value={c} />)}</datalist>
      <button
        type="button" className={BTN_PRIMARY} disabled={busy || !ok}
        onClick={() => onConfirm(med.id, freq.trim() && freq.trim() !== med.frequency_code ? { frequency_code: freq.trim() } : {})}
      >
        I&apos;m taking this
      </button>
    </div>
  )
}

export default function MedList({ meds, schedule, busyId, onConfirm, onConfirmAll, onStop, onReminders, loading, error }) {
  const pending = meds.filter(m => m.status === 'pending')
  const active = meds.filter(m => m.status === 'active' && m.active)
  const finished = meds.filter(m => m.status === 'stopped' || m.status === 'completed' || (m.status === 'active' && !m.active))

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-500">{error}</p>}
      {loading && <p className="text-sm text-slate-400">Loading medicines…</p>}

      {pending.length > 0 && (
        <section className={`${CARD} p-4 space-y-3`}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900 dark:text-slate-50">Review these</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Read from a prescription. They only count in the checks once you confirm.</p>
            </div>
            <button type="button" className={BTN_GHOST} disabled={Boolean(busyId)} onClick={() => onConfirmAll(pending.map(p => p.id))}>Confirm all</button>
          </div>
          <ul className="space-y-2">
            {pending.map(m => (
              <Row key={m.id} med={m} schedule={schedule} busy={busyId === m.id} onStop={onStop} onReminders={onReminders}>
                <PendingExtras med={m} busy={busyId === m.id} onConfirm={onConfirm} />
              </Row>
            ))}
          </ul>
        </section>
      )}

      <section className={`${CARD} p-4 space-y-3`}>
        <h2 className="font-semibold text-slate-900 dark:text-slate-50">Active medicines</h2>
        {!loading && active.length === 0 && (
          <p className="text-sm text-slate-400">No active medicines yet. Search above or scan a strip to add one.</p>
        )}
        <ul className="space-y-2">
          {active.map(m => <Row key={m.id} med={m} schedule={schedule} busy={busyId === m.id} onStop={onStop} onReminders={onReminders} />)}
        </ul>
      </section>

      {finished.length > 0 && (
        <details className="text-sm text-slate-500 dark:text-slate-400">
          <summary className="cursor-pointer">Stopped or finished ({finished.length})</summary>
          <ul className="mt-2 list-disc pl-5">{finished.map(m => <li key={m.id}>{m.raw_name}</li>)}</ul>
        </details>
      )}
    </div>
  )
}
