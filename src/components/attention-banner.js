'use client'

import { attentionSummary } from '@/lib/ui-helpers'
import { Banner } from '@/components/ui'

export const DISCLAIMER =
  'For information only, not medical advice. Please talk to your doctor or pharmacist about anything here. FamilyDoc never tells you to start, stop or change a medicine.'

/**
 * The one thing to read first: what, if anything, needs a doctor's or pharmacist's eye.
 * `review` is the response of the review API ({ findings, notCounted, checked }).
 */
export default function AttentionBanner({ review }) {
  if (!review || review.checked === 0 && review.notCounted.length === 0) return null
  const summary = attentionSummary(review)

  if (summary.level === 'none') {
    return (
      <Banner level="none" title="Nothing to flag">
        <p>
          We checked {review.checked} {review.checked === 1 ? 'medicine' : 'medicines'} against our medicine database and found
          no repeated ingredients or known interactions. This only covers what is in our database, so it is not a guarantee.
        </p>
      </Banner>
    )
  }

  return (
    <Banner level={summary.level} title={summary.headline}>
      <ul className="mt-2 space-y-3">
        {summary.items.map(item => (
          <li key={item.id}>
            <p className="font-semibold">{item.title}</p>
            <p>{item.detail}</p>
          </li>
        ))}
      </ul>
    </Banner>
  )
}
