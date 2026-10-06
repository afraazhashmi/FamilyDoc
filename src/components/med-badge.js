import { Badge } from '@/components/ui'
import { verificationBadge } from '@/lib/ui-helpers'

/** How well a medicine's contents are known, in plain words with a matching icon. */
export default function MedBadge({ kind }) {
  const b = verificationBadge(kind)
  return <Badge tone={b.tone} icon={b.icon}>{b.label}</Badge>
}
