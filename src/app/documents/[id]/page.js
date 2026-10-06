'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { useRequireUser } from '@/lib/use-require-user'
import { friendlyDate } from '@/lib/ui-helpers'
import AppHeader from '@/components/app-header'
import DocumentSummary from '@/components/document-summary'
import DocumentStructuredData from '@/components/document-structured-data'
import DocumentPreview from '@/components/document-preview'
import { Badge, Banner, Button, Card, Icon, Spinner } from '@/components/ui'

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      {[28, 40, 56].map(h => <div key={h} className="animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" style={{ height: `${h * 4}px` }} />)}
    </div>
  )
}

function RawText({ text }) {
  if (!text) return null
  return (
    <details className="group rounded-2xl bg-slate-100 p-4 dark:bg-slate-800/60">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
        <Icon name="chevronDown" className="h-5 w-5 transition-transform duration-200 group-open:rotate-180" />
        See all the text we read
      </summary>
      <pre className="mt-3 max-h-80 overflow-y-auto whitespace-pre-wrap font-mono text-sm leading-relaxed text-slate-700 dark:text-slate-200">{text}</pre>
    </details>
  )
}

export default function DocumentDetailPage() {
  const { id } = useParams()
  const router = useRouter()
  const ready = useRequireUser()

  const [doc, setDoc] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [signedUrl, setSignedUrl] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error: loadError } = await supabase
      .from('documents')
      .select('id, patient_id, title, doc_type, doctor, date, summary, raw_text, extracted_data, file_url, file_type, created_at')
      .eq('id', id)
      .single()

    if (loadError) {
      setError(loadError.code === 'PGRST116' ? 'We could not find that document.' : loadError.message)
    } else if (data) {
      setDoc(data)
      // A one-hour link to the private file.
      if (data.file_url) {
        const { data: urlData } = await supabase.storage.from('medical-docs').createSignedUrl(data.file_url, 3600)
        if (urlData?.signedUrl) setSignedUrl(urlData.signedUrl)
      }
    }
    setLoading(false)
  }, [id])

  useEffect(() => { if (ready) load() }, [ready, load])

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Spinner className="h-8 w-8 text-brand-700 dark:text-brand-300" />
      </main>
    )
  }

  const isPrescription = doc?.doc_type === 'prescription'
  const date = doc ? friendlyDate(doc.date) || friendlyDate(doc.created_at) : ''
  const backHref = doc?.patient_id ? `/patients/${doc.patient_id}/documents` : '/dashboard'

  return (
    <main className="min-h-screen px-4 pb-16 pt-5 sm:pt-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <AppHeader />

        <Link href={backHref} className="inline-flex min-h-11 items-center gap-1 rounded-xl pr-3 font-medium text-brand-800 hover:underline dark:text-brand-300">
          <Icon name="chevronLeft" /> Back to documents
        </Link>

        {loading && <PageSkeleton />}

        {!loading && error && (
          <Card className="space-y-3 p-6">
            <p role="alert" className="font-medium text-red-800 dark:text-red-200">{error}</p>
            <Button variant="secondary" onClick={() => router.back()}>Go back</Button>
          </Card>
        )}

        {!loading && !error && doc && (
          <div className="space-y-4">
            {doc.status === 'processing' && <Banner level="warn" title="Still being read"><p>This document is being read. Please check back in a moment.</p></Banner>}
            {doc.status === 'failed' && <Banner level="alert" title="We could not read this document"><p>You can still open the original below.</p></Banner>}

            <Card className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={isPrescription ? 'good' : 'info'}>{isPrescription ? 'Prescription' : 'Report'}</Badge>
                {date && <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200"><Icon name="calendar" className="h-4 w-4" /> {date}</span>}
              </div>
              <h1 className="text-3xl font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-50">
                {doc.title || (isPrescription ? 'Prescription' : 'Medical report')}
              </h1>
              {doc.doctor && <p className="inline-flex items-center gap-2 text-lg text-slate-700 dark:text-slate-200"><Icon name="user" className="h-5 w-5" /> {doc.doctor}</p>}
            </Card>

            {doc.summary && <DocumentSummary summary={doc.summary} />}
            {doc.extracted_data && <DocumentStructuredData docType={doc.doc_type} extractedData={doc.extracted_data} />}
            <DocumentPreview signedUrl={signedUrl} fileType={doc.file_type} />
            <RawText text={doc.raw_text} />
          </div>
        )}
      </div>
    </main>
  )
}
