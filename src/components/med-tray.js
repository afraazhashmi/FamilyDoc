'use client'

import { Badge, CARD, BTN_PRIMARY, BTN_GHOST, INPUT } from '@/components/med-ui'
import FindingsPanel from '@/components/findings-panel'
import { frequencyLabel } from '@/lib/meds/drafts'

/** The batch tray: medicines confirmed but not yet saved, with shared treatment details. */
export default function MedTray({ tray, defaults, onDefaults, onRemove, onSave, saving, preview, previewLoading, previewError, failedIndex }) {
  if (tray.length === 0) return null
  const set = key => e => onDefaults({ ...defaults, [key]: e.target.value })

  return (
    <section className={`${CARD} p-4 space-y-4 ring-2 ring-sky-500/20`}>
      <h2 className="font-semibold text-slate-900 dark:text-slate-50">
        {tray.length} {tray.length === 1 ? 'medicine' : 'medicines'} ready to save
      </h2>

      <ul className="space-y-2">
        {tray.map((d, i) => (
          <li
            key={d.localId}
            className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${i === failedIndex ? 'border-red-300 dark:border-red-700' : 'border-slate-200 dark:border-slate-800'}`}
          >
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-50 truncate">{d.rawName}</p>
              <Badge kind={d.badge} />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {[d.doseText, frequencyLabel(d.frequencyCode), d.foodRelation && `${d.foodRelation} food`].filter(Boolean).join(' · ') || 'No dose or frequency entered'}
              </p>
            </div>
            <button type="button" className={BTN_GHOST} onClick={() => onRemove(d.localId)} aria-label={`Remove ${d.rawName}`}>Remove</button>
          </li>
        ))}
      </ul>

      <fieldset className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <legend className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Applies to all (optional)</legend>
        <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">Start date
          <input type="date" className={INPUT} value={defaults.start_date} onChange={set('start_date')} />
        </label>
        <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">Days
          <input type="number" min="1" max="3650" className={INPUT} value={defaults.duration_days} onChange={set('duration_days')} placeholder="5" />
        </label>
        <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">Prescribed by
          <input className={INPUT} value={defaults.prescribed_by} onChange={set('prescribed_by')} placeholder="Dr…" maxLength={120} />
        </label>
      </fieldset>

      <FindingsPanel
        title="Check before saving (not yet saved)"
        findings={preview?.findings ?? []}
        notCounted={preview?.notCounted ?? []}
        medCount={preview?.checked ?? 0}
        loading={previewLoading}
        error={previewError}
      />
      {preview?.duplicates?.length > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Already on the patient&apos;s list, remove from the tray: {preview.duplicates.join(', ')}.
        </p>
      )}

      <div className="flex justify-end">
        <button type="button" className={BTN_PRIMARY} onClick={onSave} disabled={saving || preview?.duplicates?.length > 0}>
          {saving ? 'Saving…' : `Save all (${tray.length})`}
        </button>
      </div>
    </section>
  )
}
