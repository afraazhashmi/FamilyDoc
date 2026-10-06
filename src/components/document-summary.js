'use client'

import { Badge, Card } from '@/components/ui'

export default function DocumentSummary({ summary }) {
  if (!summary) return null

  return (
    <Card className="space-y-2 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">In short</h2>
        <Badge tone="info">Written by AI</Badge>
      </div>
      <p className="text-lg leading-relaxed text-slate-800 dark:text-slate-100">{summary}</p>
      <p className="text-sm text-slate-600 dark:text-slate-400">Please check it against the original document below.</p>
    </Card>
  )
}
