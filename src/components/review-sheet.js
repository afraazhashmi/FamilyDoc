'use client'

import { frequencyLabel } from '@/lib/meds/drafts'
import { attentionSummary } from '@/lib/ui-helpers'
import MedBadge from '@/components/med-badge'
import { Banner, Button, Field, Icon, Sheet, Spinner, inputClass } from '@/components/ui'

/** Last look before saving: the medicines added so far, shared course details, and the checks. */
export default function ReviewSheet({
  open, onClose, tray, defaults, onDefaults, onRemove, onSave, onAddMore,
  saving, preview, previewLoading, previewError, failedIndex,
}) {
  const set = key => e => onDefaults({ ...defaults, [key]: e.target.value })
  const summary = preview ? attentionSummary(preview) : null
  const blocked = preview?.duplicates?.length > 0

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Review ${tray.length === 1 ? 'this medicine' : `these ${tray.length} medicines`}`}
      footer={(
        <div className="flex gap-3">
          <Button variant="secondary" size="lg" onClick={onAddMore}><Icon name="plus" /> Add another</Button>
          <Button variant="go" size="lg" className="flex-1" onClick={onSave} loading={saving} disabled={blocked || tray.length === 0}>
            {saving ? 'Saving…' : `Save ${tray.length === 1 ? 'medicine' : `all ${tray.length}`}`}
          </Button>
        </div>
      )}
    >
      {tray.length === 0 && <p className="text-slate-700 dark:text-slate-200">Nothing to save yet.</p>}

      <ul className="space-y-3">
        {tray.map((d, i) => (
          <li
            key={d.localId}
            className={`flex items-start justify-between gap-3 rounded-2xl p-4 ring-1 ring-inset ${i === failedIndex ? 'bg-red-50 ring-red-300 dark:bg-red-950 dark:ring-red-800' : 'bg-slate-50 ring-slate-200 dark:bg-slate-800 dark:ring-slate-700'}`}
          >
            <div className="min-w-0 space-y-1.5">
              <p className="text-lg font-bold text-slate-900 dark:text-slate-50">{d.rawName}</p>
              <MedBadge kind={d.badge} />
              <p className="text-slate-700 dark:text-slate-200">
                {[d.doseText, frequencyLabel(d.frequencyCode), d.foodRelation && `${d.foodRelation} food`].filter(Boolean).join(' · ') || 'No dose or how-often entered'}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => onRemove(d.localId)} aria-label={`Remove ${d.rawName}`}>Remove</Button>
          </li>
        ))}
      </ul>

      <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
        <legend className="px-1 font-semibold text-slate-900 dark:text-slate-50">Same course for all of them? (optional)</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Start date" htmlFor="course-start">
            <input id="course-start" type="date" className={inputClass} value={defaults.start_date} onChange={set('start_date')} />
          </Field>
          <Field label="For how many days" htmlFor="course-days">
            <input id="course-days" type="number" min="1" max="3650" className={inputClass} value={defaults.duration_days} onChange={set('duration_days')} placeholder="5" />
          </Field>
          <Field label="Prescribed by" htmlFor="course-doctor">
            <input id="course-doctor" className={inputClass} value={defaults.prescribed_by} onChange={set('prescribed_by')} placeholder="Dr…" maxLength={120} />
          </Field>
        </div>
      </fieldset>

      <section aria-live="polite" className="space-y-2">
        <h3 className="font-semibold text-slate-900 dark:text-slate-50">Check before saving</h3>
        {previewLoading && <p className="flex items-center gap-2 text-slate-700 dark:text-slate-200"><Spinner className="h-4 w-4" /> Checking…</p>}
        {previewError && <p role="alert" className="font-medium text-red-800 dark:text-red-200">{previewError}</p>}
        {!previewLoading && !previewError && summary && (
          <Banner level={summary.level} title={summary.level === 'none' ? 'Nothing to flag' : summary.headline}>
            {summary.items.length > 0 && (
              <ul className="mt-1 space-y-2">
                {summary.items.map(item => (
                  <li key={item.id}><p className="font-semibold">{item.title}</p><p>{item.detail}</p></li>
                ))}
              </ul>
            )}
            {summary.level === 'none' && <p>No repeated ingredients or known interactions among {preview.checked} {preview.checked === 1 ? 'medicine' : 'medicines'}. This only covers what is in our list.</p>}
          </Banner>
        )}
        {blocked && (
          <Banner level="warn"><p>Already on the list, please remove from here: {preview.duplicates.join(', ')}.</p></Banner>
        )}
      </section>
    </Sheet>
  )
}
