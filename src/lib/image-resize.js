/** Fits an image inside a square of `maxEdge` px, keeping its aspect ratio. */
export function fitWithin(width, height, maxEdge) {
  const longest = Math.max(width, height)
  if (longest <= maxEdge) return { width, height }
  const scale = maxEdge / longest
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/**
 * Browser only. Phone photos are several MB; Vercel rejects request bodies over
 * 4.5 MB, so the photo is shrunk and re-encoded as JPEG before upload.
 */
export async function resizeImage(file, maxEdge = 1600, quality = 0.85) {
  const bitmap = await createImageBitmap(file)
  const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error('Could not process that photo. Please try another one.')
  return new File([blob], 'strip.jpg', { type: 'image/jpeg' })
}
