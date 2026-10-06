'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import {
  scanStrip, fetchMedications, fetchReview, previewReview, saveMedications, patchMedication,
} from '@/lib/meds-client'
import { resizeImage } from '@/lib/image-resize'
import {
  draftFromBrand, draftFromSalt, addSaltToDraft, draftUnresolved, draftToPayload, cleanDefaults,
} from '@/lib/meds/drafts'
import { openRowKey } from '@/lib/meds/medication-input'
import CameraModal from '@/components/camera-modal'
import MedSearchBox from '@/components/med-search-box'
import ConfirmCard from '@/components/confirm-card'
import MedTray from '@/components/med-tray'
import MedList from '@/components/med-list'
import FindingsPanel from '@/components/findings-panel'
import TodayTimeline from '@/components/today-timeline'
import { CARD, BTN_PRIMARY, BTN_GHOST, INPUT } from '@/components/med-ui'

const EMPTY_DEFAULTS = { start_date: '', duration_days: '', prescribed_by: '' }
const keyOf = d => openRowKey({ brand_id: d.brandId, raw_name: d.rawName })

export default function PatientMedsPage() {
  const { id: patientId } = useParams()
  const nextId = useRef(0)
  const newId = () => `d${++nextId.current}`

  const [patient, setPatient] = useState(null)
  const [meds, setMeds] = useState([])
  const [review, setReview] = useState({ findings: [], schedule: null, notCounted: [], checked: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState(null)

  const [card, setCard] = useState(null) // { scan, photoUrl, localId } | { draft }
  const [pendingSalt, setPendingSalt] = useState(null) // suggestion awaiting a strength
  const [strength, setStrength] = useState('')
  const [extending, setExtending] = useState(null) // generic draft receiving another ingredient
  const [tray, setTray] = useState([])
  const [defaults, setDefaults] = useState(EMPTY_DEFAULTS)
  const [saving, setSaving] = useState(false)
  const [failedIndex, setFailedIndex] = useState(null)
  const [preview, setPreview] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')

  const [cameraOpen, setCameraOpen] = useState(false)
  const [scanning, setScanning] = useState(false)
  const fileInput = useRef(null)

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

  useEffect(() => {
    supabase.from('patients').select('id,name').eq('id', patientId).maybeSingle().then(({ data }) => setPatient(data))
    reload()
  }, [patientId, reload])

  // Preview the checks for the tray, debounced, ignoring stale answers.
  const previewSeq = useRef(0)
  useEffect(() => {
    if (tray.length === 0) {
      // Also retire any request still in flight, so a late answer cannot repaint an empty tray.
      previewSeq.current++
      setPreview(null)
      setPreviewError('')
      setPreviewLoading(false)
      return
    }
    const id = ++previewSeq.current
    setPreviewLoading(true)
    const timer = setTimeout(async () => {
      try {
        const body = { medications: tray.map(draftToPayload), defaults: cleanDefaults(defaults) }
        const out = await previewReview(patientId, body)
        if (id === previewSeq.current) {
          setPreview(out)
          setPreviewError('')
        }
      } catch (err) {
        if (id === previewSeq.current) setPreviewError(err.message)
      } finally {
        if (id === previewSeq.current) setPreviewLoading(false)
      }
    }, 400)
    return () => clearTimeout(timer)
    // `meds` is a dependency so the preview re-runs when the saved list changes (a save, a stop).
  }, [tray, defaults, patientId, meds])

  // Warn before leaving with unsaved medicines.
  useEffect(() => {
    if (tray.length === 0) return
    const warn = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [tray.length])

  // Release the strip photo's object URL if the page goes away with a card still open.
  const photoUrlRef = useRef(null)
  useEffect(() => { photoUrlRef.current = card?.photoUrl ?? null }, [card])
  useEffect(() => () => { if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current) }, [])

  function closeCard() {
    if (card?.photoUrl) URL.revokeObjectURL(card.photoUrl)
    setCard(null)
    setExtending(null)
  }

  function onPick(row) {
    setNotice('')
    if (row.kind === 'brand') setCard({ draft: draftFromBrand(row, newId()) })
    else if (row.kind === 'salt') { setPendingSalt(row); setStrength('') }
    else setCard({ draft: draftUnresolved(row.label, newId()) })
  }

  function submitStrength(e) {
    e.preventDefault()
    try {
      const mg = Number(strength)
      const draft = extending ? addSaltToDraft(extending, pendingSalt, mg) : draftFromSalt(pendingSalt, mg, newId())
      setCard({ draft })
      setPendingSalt(null)
      setExtending(null)
    } catch (err) {
      setNotice(err.message)
    }
  }

  async function onScanFile(file) {
    setNotice('')
    setScanning(true)
    try {
      const small = await resizeImage(file)
      const scan = await scanStrip(patientId, small)
      if (scan.verification.outcome === 'unreadable') {
        const reason = scan.verification.reason
        setNotice(reason === 'no_known_salts'
          ? 'We could read the strip, but none of its ingredients are in our database. Try typing the medicine instead.'
          : reason === 'unconfirmed_candidate'
            ? 'We found a brand with a similar name but the strip did not show its ingredients, so we cannot confirm it. Try a clearer photo of the composition, or type the medicine.'
            : 'We could not read that strip. Try a sharper, well-lit photo of the printed side, or type the name.')
        return
      }
      setCard({ scan, photoUrl: URL.createObjectURL(small), localId: newId() })
    } catch (err) {
      setNotice(err.message)
    } finally {
      setScanning(false)
    }
  }

  function addToTray(draft) {
    if (tray.some(t => keyOf(t) === keyOf(draft))) {
      setNotice(`${draft.rawName} is already in the tray.`)
    } else {
      setTray(t => [...t, draft])
      setNotice('')
    }
    closeCard()
  }

  async function saveAll() {
    setSaving(true)
    setFailedIndex(null)
    try {
      const out = await saveMedications(patientId, { medications: tray.map(draftToPayload), defaults: cleanDefaults(defaults) })
      setNotice(`Saved ${out.medications.length} ${out.medications.length === 1 ? 'medicine' : 'medicines'}.`)
      setTray([])
      setDefaults(EMPTY_DEFAULTS)
      await reload()
    } catch (err) {
      setNotice(err.message)
      if (Number.isInteger(err.body?.index)) setFailedIndex(err.body.index)
    } finally {
      setSaving(false)
    }
  }

  async function change(id, body) {
    setBusyId(id)
    try {
      await patchMedication(id, body)
      await reload()
    } catch (err) {
      setNotice(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function confirmAll(ids) {
    setBusyId(ids[0])
    try {
      for (const id of ids) await patchMedication(id, { action: 'confirm' })
    } catch (err) {
      setNotice(err.message)
    } finally {
      setBusyId(null)
      await reload()
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link href="/dashboard" className="text-sm text-sky-600 dark:text-sky-400 hover:underline">← Back</Link>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
            {patient ? `${patient.name}'s medicines` : 'Medicines'}
          </h1>
        </div>
      </div>

      <section className={`${CARD} p-4 space-y-3`}>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <MedSearchBox
              onPick={onPick}
              disabled={Boolean(card) || scanning}
              placeholder={extending ? `Ingredient to add to ${extending.rawName}…` : 'Type a medicine name or ingredient…'}
            />
          </div>
          <button type="button" className={BTN_PRIMARY} disabled={Boolean(card) || scanning} onClick={() => setCameraOpen(true)}>
            {scanning ? 'Reading strip…' : 'Scan strip'}
          </button>
          <button type="button" className={BTN_GHOST} disabled={Boolean(card) || scanning} onClick={() => fileInput.current?.click()}>
            Upload photo
          </button>
          <input
            ref={fileInput} type="file" accept="image/*" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onScanFile(f) }}
          />
        </div>

        {pendingSalt && (
          <form onSubmit={submitStrength} className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
              Strength of {pendingSalt.label} (mg)
              <input className={`${INPUT} w-40`} inputMode="decimal" value={strength} onChange={e => setStrength(e.target.value)} placeholder="500" autoFocus />
            </label>
            <button type="submit" className={BTN_PRIMARY}>Continue</button>
            <button type="button" className={BTN_GHOST} onClick={() => { setPendingSalt(null); setExtending(null) }}>Cancel</button>
          </form>
        )}

        {notice && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">{notice}</p>}
      </section>

      {card && (
        <ConfirmCard
          draft={card.draft} scan={card.scan} photoUrl={card.photoUrl} localId={card.localId}
          onAdd={addToTray} onCancel={closeCard}
          onAddIngredient={d => { setExtending(d); setCard(null) }}
        />
      )}

      <MedTray
        tray={tray} defaults={defaults} onDefaults={setDefaults}
        onRemove={id => { setFailedIndex(null); setTray(t => t.filter(d => d.localId !== id)) }}
        onSave={saveAll} saving={saving} failedIndex={failedIndex}
        preview={preview} previewLoading={previewLoading} previewError={previewError}
      />

      <MedList
        meds={meds} schedule={review.schedule} busyId={busyId} loading={loading} error={error}
        onConfirm={(id, edits) => change(id, { action: 'confirm', ...edits })}
        onConfirmAll={confirmAll}
        onStop={id => change(id, { action: 'stop' })}
        onReminders={(id, r) => change(id, { action: 'edit', reminder_times: r.times, reminders_enabled: r.enabled })}
      />

      <FindingsPanel findings={review.findings} notCounted={review.notCounted} medCount={review.checked} loading={loading} error={error} />
      <TodayTimeline schedule={review.schedule} />

      <CameraModal open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={onScanFile} />
    </main>
  )
}
