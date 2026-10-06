'use client'

import { useState } from 'react'
import { Button, Card, EmptyState, Icon, Spinner } from '@/components/ui'
import { cn } from '@/lib/utils'

/** The original file, so the reading can always be checked against it. */
export default function DocumentPreview({ signedUrl, fileType }) {
  const [loaded, setLoaded] = useState(false)
  const isPDF = fileType === 'application/pdf'

  if (!signedUrl) {
    return <EmptyState icon="file" title="The original file is not available" />
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">The original</h2>
        <Button as="a" href={signedUrl} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm">
          Open in a new tab <Icon name="chevronRight" className="h-4 w-4" />
        </Button>
      </div>

      {isPDF ? (
        <div className="relative">
          {!loaded && (
            <div className="absolute inset-0 z-10 flex h-[30rem] items-center justify-center bg-slate-50 dark:bg-slate-800/60">
              <Spinner className="h-7 w-7 text-brand-700 dark:text-brand-300" />
            </div>
          )}
          <iframe src={signedUrl} title="The original document (PDF)" className="h-[30rem] w-full sm:h-[42rem]" onLoad={() => setLoaded(true)} />
        </div>
      ) : (
        <div className="p-4">
          {!loaded && <div className="h-64 w-full animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />}
          <img
            src={signedUrl} alt="The original document"
            className={cn('max-h-[38rem] w-full rounded-xl object-contain', !loaded && 'hidden')}
            onLoad={() => setLoaded(true)}
          />
        </div>
      )}
    </Card>
  )
}
