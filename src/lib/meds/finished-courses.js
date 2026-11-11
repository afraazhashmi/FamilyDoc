import { finishedRowsToComplete } from './review'

/**
 * Marks as 'completed' the finished courses (still 'active', end date passed) of the products in
 * `newRows`. The database allows only one pending or active row per patient and product, so this
 * must run before a new row for the same product is inserted or a pending one is confirmed.
 * Throws if the write fails, so the caller does not go on to insert. Returns how many it closed.
 */
export async function closeFinishedCourses(client, patientId, newRows, openRows, today) {
  const ids = finishedRowsToComplete(newRows, openRows, today)
  if (ids.length === 0) return 0
  const { error } = await client
    .from('patient_medications').update({ status: 'completed' })
    .eq('patient_id', patientId).in('id', ids)
  if (error) throw new Error(error.message)
  return ids.length
}
