'use client'

import { useEffect, useRef, useState } from 'react'
import { scanStrip } from '@/lib/meds-client'
import { resizeImage } from '@/lib/image-resize'
import { draftFromBrand, draftFromSalt, addSaltToDraft, draftUnresolved } from '@/lib/meds/drafts'
import CameraModal from '@/components/camera-modal'
import ConfirmCard from '@/components/confirm-card'
import MedSearchBox from '@/components/med-search-box'
import { Banner, Button, Field, Icon, Sheet, Spinner, inputClass } from '@/components/ui'

/**
 * Add one or more medicines. Three ways in (scan a strip, search by name, upload a photo), then a
 * "is this right?" step. Added medicines wait in a tray until the person reviews and saves them.
 *
 * `onAdd(draft)` returns `{ ok: true }` or `{ ok: false, message }` (for example "already added").
 */
export default function AddMedicineSheet({ open, onClose, patientId, addedCount, onAdd, onReview }) {
  const nextId = useRef(0)
  const newId = () => `d${++nextId.current}`
  const fileInput = useRef(null)

  const [card, setCard] = useState(null) // { scan, photoUrl, localId } | { draft }
  const [pendingSalt, setPendingSalt] = useState(null)
  const [strength, setStrength] = useState('')
  const [extending, setExtending] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [notice, setNotice] = useState(null) // { level, text }

  // Release the strip photo's object URL when it is no longer shown.
  const photoUrlRef = useRef(null)
  useEffect(() => { photoUrlRef.current = card?.photoUrl ?? null }, [card])
  useEffect(() => () => { if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current) }, [])

  // Start fresh each time the sheet opens.
  useEffect(() => {
    if (open) return
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current)
    setCard(null); setPendingSalt(null); setStrength(''); setExtending(null); setScanning(false); setNotice(null)
  }, [open])

  function closeCard() {
    if (card?.photoUrl) URL.revokeObjectURL(card.photoUrl)
    setCard(null)
    setExtending(null)
  }

  function onPick(row) {
    setNotice(null)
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
      setNotice({ level: 'warn', text: err.message })
    }
  }

  async function onScanFile(file) {
    setNotice(null)
    setScanning(true)
    try {
      const small = await resizeImage(file)
      const scan = await scanStrip(patientId, small)
      if (scan.verification.outcome === 'unreadable') {
        const reason = scan.verification.reason
        setNotice({
          level: 'warn',
          text: reason === 'no_known_salts'
            ? 'We could read the strip, but none of its ingredients are in our list. Try searching for the medicine by name instead.'
            : reason === 'unconfirmed_candidate'
              ? 'We found a medicine with a similar name, but the strip did not show its ingredients, so we cannot be sure. Try a clearer photo of the ingredients, or search by name.'
              : 'We could not read that strip. Try a sharper photo in good light, showing the printed side, or search by name.',
        })
        return
      }
      setCard({ scan, photoUrl: URL.createObjectURL(small), localId: newId() })
    } catch (err) {
      setNotice({ level: 'warn', text: err.message })
    } finally {
      setScanning(false)
    }
  }

  function add(draft) {
    const result = onAdd(draft)
    if (!result.ok) {
      setNotice({ level: 'warn', text: result.message })
    } else {
      setNotice({ level: 'good', text: `${draft.rawName} added. You can add another, or review and save.` })
    }
    closeCard()
  }

  const title = card ? 'Is this right?' : pendingSalt ? `How strong is ${pendingSalt.label}?` : 'Add a medicine'

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={title}
        footer={!card && !pendingSalt && addedCount > 0 ? (
          <Button variant="go" size="lg" className="w-full" onClick={onReview}>
            <Icon name="check" /> Review and save ({addedCount})
          </Button>
        ) : null}
      >
        {notice && (
          <Banner level={notice.level === 'good' ? 'none' : 'warn'}><p>{notice.text}</p></Banner>
        )}

        {card && (
          <ConfirmCard
            draft={card.draft} scan={card.scan} photoUrl={card.photoUrl} localId={card.localId}
            onAdd={add} onCancel={closeCard}
            onAddIngredient={d => { setExtending(d); setCard(null) }}
          />
        )}

        {!card && pendingSalt && (
          <form onSubmit={submitStrength} className="space-y-4">
            <Field label={`Strength of ${pendingSalt.label}, in mg`} htmlFor="strength" hint="You can find this on the packet, for example 500">
              <input id="strength" className={inputClass} inputMode="decimal" value={strength} onChange={e => setStrength(e.target.value)} placeholder="500" autoFocus />
            </Field>
            <div className="flex gap-3">
              <Button variant="secondary" size="lg" onClick={() => { setPendingSalt(null); setExtending(null) }}>Back</Button>
              <Button type="submit" size="lg" className="flex-1">Continue</Button>
            </div>
          </form>
        )}

        {!card && !pendingSalt && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button" disabled={scanning} onClick={() => setCameraOpen(true)}
                className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-brand-700 bg-brand-50 p-4 text-center font-semibold text-brand-900 transition-colors duration-200 hover:bg-brand-100 disabled:opacity-60 cursor-pointer dark:border-brand-400 dark:bg-slate-800 dark:text-brand-200 dark:hover:bg-slate-700"
              >
                {scanning ? <Spinner className="h-8 w-8" /> : <Icon name="camera" className="h-8 w-8" />}
                <span className="text-lg">{scanning ? 'Reading the strip…' : 'Scan the strip'}</span>
                <span className="text-sm font-normal text-slate-700 dark:text-slate-300">Take a photo of the medicine strip</span>
              </button>
              <button
                type="button" disabled={scanning} onClick={() => fileInput.current?.click()}
                className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 bg-white p-4 text-center font-semibold text-slate-900 transition-colors duration-200 hover:bg-slate-50 disabled:opacity-60 cursor-pointer dark:border-slate-600 dark:bg-slate-900 dark:text-slate-50 dark:hover:bg-slate-800"
              >
                <Icon name="upload" className="h-8 w-8" />
                <span className="text-lg">Upload a photo</span>
                <span className="text-sm font-normal text-slate-700 dark:text-slate-300">Choose one you already took</span>
              </button>
              <input
                ref={fileInput} type="file" accept="image/*" className="hidden"
                onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onScanFile(f) }}
              />
            </div>

            <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300" aria-hidden="true">
              <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" /> or <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
            </div>

            <Field label="Search by name" htmlFor="med-search-wrap">
              <div id="med-search-wrap">
                <MedSearchBox
                  onPick={onPick} disabled={scanning}
                  placeholder={extending ? `Ingredient to add to ${extending.rawName}…` : 'Type a medicine name, e.g. Dolo 650'}
                />
              </div>
            </Field>
          </>
        )}
      </Sheet>

      <CameraModal open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={onScanFile} />
    </>
  )
}
