import { buildPendingRows } from './ingest'
import { dropDuplicateOpenRows } from './review'
import { closeFinishedCourses } from './finished-courses'
import { todayInIndia } from '../dates'

/**
 * Writes prescription suggestions as pending medication rows. Runs with the service role, so it
 * refuses to write unless the caller was shown to own the patient: otherwise one user could plant
 * rows on another's patient, and the open-row index would then block that patient's own list.
 * Never throws: the upload it follows has already succeeded.
 */
export async function suggestPending(admin, { deps, ownsPatient, userId, patientId, documentId, medications, docDate }) {
  if (!ownsPatient) return 0
  try {
    const candidates = await buildPendingRows(medications, {
      deps, base: { user_id: userId, patient_id: patientId, document_id: documentId }, docDate,
    })
    const today = todayInIndia()
    const { data: open } = await admin
      .from('patient_medications').select('id,brand_id,raw_name,status,end_date')
      .eq('patient_id', patientId).in('status', ['pending', 'active'])
    const { keep } = dropDuplicateOpenRows(candidates, open ?? [], today)
    if (keep.length === 0) return 0

    // A finished course would otherwise hold the one-open-row slot and make this insert fail.
    await closeFinishedCourses(admin, patientId, keep, open ?? [], today)

    const { error } = await admin.from('patient_medications').insert(keep)
    if (error) throw error
    return keep.length
  } catch (err) {
    console.error('[process-document] medication suggestions failed:', err.message)
    return 0
  }
}
