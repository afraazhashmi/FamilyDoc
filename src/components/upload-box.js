'use client'

import { useState, useCallback } from 'react'
import { useDropzone } from 'react-dropzone'
import { Banner, Button, Icon } from '@/components/ui'
import { cn } from '@/lib/utils'

const MAX_SIZE = 10 * 1024 * 1024 // 10 MB

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const TYPE_LABEL = { 'application/pdf': 'PDF', 'image/jpeg': 'Photo (JPG)', 'image/png': 'Photo (PNG)' }

/** Add a prescription or report: drop a file, choose one, or take a photo. Then read it. */
export default function UploadBox({ file, onFile, onClearFile, onScanClick, onUpload, isUploading }) {
  const [error, setError] = useState(null)

  const onDrop = useCallback((accepted, rejected) => {
    setError(null)
    if (rejected.length > 0) {
      const code = rejected[0].errors[0].code
      setError(code === 'file-too-large' ? 'That file is too large. The limit is 10 MB.' : 'That file type is not supported. Please use a PDF, JPG or PNG.')
      return
    }
    if (accepted.length > 0) onFile(accepted[0])
  }, [onFile])

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    accept: { 'application/pdf': ['.pdf'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'] },
    maxSize: MAX_SIZE,
    multiple: false,
    noClick: true,
    noKeyboard: true,
    onDrop,
  })

  if (file) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-4 rounded-2xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:ring-slate-700">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-800 dark:bg-slate-700 dark:text-brand-200">
            <Icon name="file" className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold text-slate-900 dark:text-slate-50">{file.name}</p>
            <p className="text-slate-600 dark:text-slate-300">{TYPE_LABEL[file.type] ?? file.type} · {formatSize(file.size)}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => { onClearFile(); setError(null) }} disabled={isUploading}>Remove</Button>
        </div>
        <Button variant="go" size="lg" className="w-full" onClick={onUpload} loading={isUploading}>
          {isUploading ? 'Reading the document…' : <><Icon name="check" /> Read this document</>}
        </Button>
        {isUploading && <p className="text-center text-slate-600 dark:text-slate-300">This can take up to a minute. Please keep this page open.</p>}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {error && <Banner level="warn"><p>{error}</p></Banner>}
      <div
        {...getRootProps()}
        className={cn(
          'rounded-2xl border-2 border-dashed p-6 text-center transition-colors duration-200 sm:p-8',
          isDragActive
            ? 'border-brand-700 bg-brand-50 dark:border-brand-400 dark:bg-slate-800'
            : 'border-slate-300 bg-slate-50/60 dark:border-slate-600 dark:bg-slate-900'
        )}
      >
        <input {...getInputProps()} />
        <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-800 dark:bg-slate-800 dark:text-brand-200">
          <Icon name="upload" className="h-7 w-7" />
        </span>
        <p className="text-lg font-semibold text-slate-900 dark:text-slate-50">
          {isDragActive ? 'Drop it here' : 'Add a prescription or report'}
        </p>
        <p className="mt-1 text-slate-600 dark:text-slate-300">PDF, JPG or PNG, up to 10 MB</p>
        <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
          <Button size="lg" onClick={open}><Icon name="file" /> Choose a file</Button>
          <Button size="lg" variant="secondary" onClick={onScanClick}><Icon name="camera" /> Take a photo</Button>
        </div>
      </div>
    </div>
  )
}
