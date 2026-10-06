'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchMedications, fetchReview, previewReview, saveMedications, patchMedication } from '@/lib/meds-client'
import { draftToPayload, cleanDefaults } from '@/lib/meds/drafts'
import { openRowKey } from '@/lib/meds/medication-input'
import { usePatient } from '@/components/patient-context'
import AddMedicineSheet from '@/components/add-medicine-sheet'
import ReviewSheet from '@/components/review-sheet'
import AttentionBanner, { DISCLAIMER } from '@/components/attention-banner'
import FindingsPanel from '@/components/findings-panel'
import { MedicineCard, PendingCard } from '@/components/medicine-card'
import { Banner, Button, Card, EmptyState, Icon, Sheet, useToast } from '@/components/ui'

const EMPTY_DEFAULTS = { start_date: '', duration_days: '', prescribed_by: '' }
const keyOf = d => openRowKey({ brand_id: d.brandId, raw_name: d.rawName })

function ListSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      {[0, 1].map(i => <div key={i} className="h-44 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />)}
    </div>
  )
}

export default function MedicinesPage() {
  const { patient, patientId } = usePatient()
  const { toast, show } = useToast()

  const [meds, setMeds] = useState([])
  const [review, setReview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [stopTarget, setStopTarget] = useState(null)

  const [addOpen, setAddOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [tray, setTray] = useState([])
  const [defaults, setDefaults] = useState(EMPTY_DEFAULTS)
  const [saving, setSaving] = useState(false)
  const [failedIndex, setFailedIndex] = useState(null)
  const [saveError, setSaveError] = useState('')
  const [preview, setPreview] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')

  const reload = useCallback(async () => {
    try {
      const [m, r] = await Promise.all([fetchMedications(patientId), fetchReview(patientId)])
      setMeds(m.medications)
      setReview(r)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [patientId])

  useEffect(() => { reload() }, [reload])

  // "Add a medicine" from the Today page lands here ready to add.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('add') === '1') setAddOpen(true)
  }, [])

  // Preview the checks for what has been added so far, debounced, ignoring stale answers.
  const previewSeq = useRef(0)
  useEffect(() => {
    if (tray.length === 0) {
      // Also retire any request still in flight, so a late answer cannot repaint an empty tray.
      previewSeq.current++
      setPreview(null); setPreviewError(''); setPreviewLoading(false)
      return
    }
    const id = ++previewSeq.current
    setPreviewLoading(true)
    const timer = setTimeout(async () => {
      try {
        const out = await previewReview(patientId, { medications: tray.map(draftToPayload), defaults: cleanDefaults(defaults) })
        if (id === previewSeq.current) { setPreview(out); setPreviewError('') }
      } catch (err) {
        if (id === previewSeq.current) setPreviewError(err.message)
      } finally {
        if (id === previewSeq.current) setPreviewLoading(false)
      }
    }, 400)
    return () => clearTimeout(timer)
    // `meds` is a dependency so the preview re-runs when the saved list changes (a save, a stop).
  }, [tray, defaults, patientId, meds])

  // Warn before leaving with medicines that are not saved yet.
  useEffect(() => {
    if (tray.length === 0) return
    const warn = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [tray.length])

  function addToTray(draft) {
    if (tray.some(t => keyOf(t) === keyOf(draft))) {
      return { ok: false, message: `${draft.rawName} is already in this list.` }
    }
    setTray(t => [...t, draft])
    return { ok: true }
  }

  function removeFromTray(localId) {
    setFailedIndex(null)
    setSaveError('')
    setTray(t => {
      const next = t.filter(d => d.localId !== localId)
      if (next.length === 0) setReviewOpen(false)
      return next
    })
  }

  async function saveAll() {
    setSaving(true)
    setFailedIndex(null)
    setSaveError('')
    try {
      const out = await saveMedications(patientId, { medications: tray.map(draftToPayload), defaults: cleanDefaults(defaults) })
      const n = out.medications.length
      setTray([])
      setDefaults(EMPTY_DEFAULTS)
      setReviewOpen(false)
      show(`Saved ${n} ${n === 1 ? 'medicine' : 'medicines'}`)
      await reload()
    } catch (err) {
      setSaveError(err.message)
      if (Number.isInteger(err.body?.index)) setFailedIndex(err.body.index)
    } finally {
      setSaving(false)
    }
  }

  async function change(id, body, message) {
    setBusyId(id)
    try {
      await patchMedication(id, body)
      if (message) show(message)
      await reload()
    } catch (err) {
      show(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function confirmStop() {
    const target = stopTarget
    setStopTarget(null)
    await change(target.id, { action: 'stop' }, target.status === 'pending' ? `${target.raw_name} dismissed` : `${target.raw_name} marked as stopped`)
  }

  const pending = meds.filter(m => m.status === 'pending')
  const active = meds.filter(m => m.status === 'active' && m.active)
  const finished = meds.filter(m => m.status === 'stopped' || m.status === 'completed' || (m.status === 'active' && !m.active))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">Medicines</h2>
        <Button size="lg" onClick={() => setAddOpen(true)}><Icon name="plus" /> Add a medicine</Button>
      </div>

      {tray.length > 0 && (
        <Banner level="note" title={`${tray.length} ${tray.length === 1 ? 'medicine is' : 'medicines are'} added but not saved yet`}>
          <div className="mt-2">
            <Button variant="go" onClick={() => setReviewOpen(true)}><Icon name="check" /> Review and save</Button>
          </div>
        </Banner>
      )}

      {loading && <ListSkeleton />}

      {!loading && error && (
        <Card className="space-y-3 p-6">
          <p role="alert" className="font-medium text-red-800 dark:text-red-200">We could not load the medicines: {error}</p>
          <Button variant="secondary" onClick={reload}>Try again</Button>
        </Card>
      )}

      {!loading && !error && (
        <>
          <AttentionBanner review={review} />

          {pending.length > 0 && (
            <section className="space-y-4" aria-label="Waiting for you to confirm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-slate-50">Please confirm</h3>
                  <p className="text-slate-700 dark:text-slate-200">We read these from a prescription. They only count in the checks once you confirm them.</p>
                </div>
                <Button
                  variant="secondary" disabled={Boolean(busyId)}
                  onClick={async () => {
                    setBusyId(pending[0].id)
                    try { for (const m of pending) await patchMedication(m.id, { action: 'confirm' }); show('All confirmed') }
                    catch (err) { show(err.message) }
                    finally { setBusyId(null); await reload() }
                  }}
                >
                  Confirm all
                </Button>
              </div>
              {pending.map(m => (
                <PendingCard
                  key={m.id} med={m} busy={busyId === m.id}
                  onConfirm={(id, edits) => change(id, { action: 'confirm', ...edits }, `${m.raw_name} confirmed`)}
                  onDismiss={setStopTarget}
                />
              ))}
            </section>
          )}

          {active.length === 0 && pending.length === 0 ? (
            <EmptyState
              icon="pill" title={`No medicines for ${patient.name} yet`}
              action={<Button size="lg" onClick={() => setAddOpen(true)}><Icon name="plus" /> Add a medicine</Button>}
            >
              Scan the strip from a packet, or search for the medicine by name.
            </EmptyState>
          ) : (
            active.length > 0 && (
              <section className="space-y-4" aria-label="Medicines being taken">
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-50">Taking now</h3>
                {active.map(m => (
                  <MedicineCard
                    key={m.id} med={m} schedule={review?.schedule} busy={busyId === m.id}
                    onStop={setStopTarget}
                    onReminders={(id, r) => change(id, { action: 'edit', reminder_times: r.times, reminders_enabled: r.enabled })}
                  />
                ))}
              </section>
            )
          )}

          {finished.length > 0 && (
            <details className="rounded-2xl bg-slate-100 p-4 text-slate-800 dark:bg-slate-800/60 dark:text-slate-100">
              <summary className="cursor-pointer font-medium">Stopped, finished or not started yet ({finished.length})</summary>
              <ul className="mt-2 list-disc space-y-1 pl-6">{finished.map(m => <li key={m.id}>{m.raw_name}</li>)}</ul>
            </details>
          )}

          {review && (review.findings.length > 0 || review.notCounted.length > 0) && (
            <details className="group rounded-2xl">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-brand-800 dark:text-brand-300">
                <Icon name="chevronDown" className="h-5 w-5 transition-transform duration-200 group-open:rotate-180" />
                See the full details of the checks
              </summary>
              <div className="mt-3"><FindingsPanel findings={review.findings} notCounted={review.notCounted} /></div>
            </details>
          )}

          <p className="text-sm text-slate-600 dark:text-slate-400">{DISCLAIMER}</p>
        </>
      )}

      <AddMedicineSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        patientId={patientId}
        addedCount={tray.length}
        onAdd={addToTray}
        onReview={() => { setAddOpen(false); setReviewOpen(true) }}
      />

      <ReviewSheet
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        tray={tray}
        defaults={defaults}
        onDefaults={setDefaults}
        onRemove={removeFromTray}
        onSave={saveAll}
        onAddMore={() => { setReviewOpen(false); setAddOpen(true) }}
        saving={saving}
        preview={preview}
        previewLoading={previewLoading}
        previewError={saveError || previewError}
        failedIndex={failedIndex}
      />

      <Sheet
        open={Boolean(stopTarget)} onClose={() => setStopTarget(null)}
        title={stopTarget?.status === 'pending' ? `Not ${stopTarget?.raw_name}?` : `Mark ${stopTarget?.raw_name} as stopped?`}
        footer={(
          <div className="flex gap-3">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setStopTarget(null)}>Keep it</Button>
            <Button variant="danger" size="lg" className="flex-1" onClick={confirmStop}>
              {stopTarget?.status === 'pending' ? 'Yes, remove it' : 'Yes, mark as stopped'}
            </Button>
          </div>
        )}
      >
        <p className="text-slate-700 dark:text-slate-200">
          {stopTarget?.status === 'pending'
            ? 'It will be removed from the list of medicines to confirm.'
            : 'It will leave today\'s timetable and the checks. This only updates your list; it is not medical advice to stop a medicine.'}
        </p>
      </Sheet>

      {toast}
    </div>
  )
}
