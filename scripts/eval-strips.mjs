// Measures strip reading against hand-labelled photos.
//
//   npx vite-node scripts/eval-strips.mjs <photoDir> <groundTruth.json>
//
// Needs GROQ_API_KEY and the two NEXT_PUBLIC_SUPABASE_* values in .env.local.
// The catalogue tables are public-read, so the anon key is enough.
import fs from 'node:fs'
import path from 'node:path'
import Groq from 'groq-sdk'
import { createClient } from '@supabase/supabase-js'
import { STRIP_PROMPT, parsePrinted } from '../src/lib/meds/strip-read'
import { lookupName, printedSaltName, verifyStrip } from '../src/lib/meds/strip-verify'
import { resolveBrand } from '../src/lib/meds/salt-resolver'
import { makeDbDeps } from '../src/lib/meds/db-deps'
import { scoreStrip, summarise } from '../src/lib/meds/strip-eval'
import { VISION_MODEL } from '../src/lib/groq-models'

const [photoDir, truthFile] = process.argv.slice(2)
if (!photoDir || !truthFile) {
  console.error('Usage: npx vite-node scripts/eval-strips.mjs <photoDir> <groundTruth.json>')
  process.exit(1)
}

// Minimal .env.local reader (vite-node does not load it).
const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)
    .filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')])
)

const groq = new Groq({ apiKey: env.GROQ_API_KEY })
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const deps = makeDbDeps(db)
const truths = JSON.parse(fs.readFileSync(truthFile, 'utf8'))
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }

const scores = []
const failures = []
for (const truth of truths) {
  const file = path.join(photoDir, truth.file)
  const mime = MIME[path.extname(file).toLowerCase()]
  if (!mime || !fs.existsSync(file)) { console.error(`skip ${truth.file}: missing or unsupported`); continue }

  const b64 = fs.readFileSync(file).toString('base64')
  let printed
  try {
    const completion = await groq.chat.completions.create({
      model: VISION_MODEL, temperature: 0, response_format: { type: 'json_object' }, reasoning_effort: 'none',
      messages: [{ role: 'user', content: [
        { type: 'text', text: STRIP_PROMPT },
        { type: 'image_url', image_url: { url: `data:${mime};base64,${b64}` } },
      ] }],
    })
    printed = parsePrinted(JSON.parse(completion.choices[0].message.content.trim()))
  } catch (err) {
    // A rate limit or an outage says nothing about the strip, so it must not count as "unreadable".
    console.error(`${truth.file}: read failed (${err.message}); left out of the rates`)
    failures.push(truth.file)
    continue
  }

  const dbMatch = printed.brandName
    ? await resolveBrand(lookupName(printed), deps)
    : { status: 'unresolved', brand: null, candidate: null, salts: [] }
  const names = [...new Set(printed.composition.map(c => printedSaltName(c.salt)).filter(Boolean))]
  const known = new Map()
  if (names.length) {
    const { data } = await db.from('salts').select('id,name,max_daily_mg').in('name', names)
    for (const s of data ?? []) known.set(s.name, { saltId: s.id, name: s.name, maxDailyMg: s.max_daily_mg })
  }

  const verification = verifyStrip(printed, dbMatch, known)
  const score = scoreStrip(truth, printed, verification)
  scores.push(score)
  console.log(`${truth.file}: ${score.outcome} brand=${score.brandRead} composition=${score.compositionRead}`)
  await new Promise(r => setTimeout(r, 4000)) // stay under the Groq free-tier rate limit
}

const s = summarise(scores)
const pct = r => `${(r * 100).toFixed(1)}%`
const report = `# Strip reading evaluation

Run: ${new Date().toISOString().slice(0, 10)} · model: \`${VISION_MODEL}\` · photos scored: ${s.total}${failures.length ? ` · **${failures.length} not scored because the reader failed** (${failures.join(', ')}); re-run for those` : ''}

| Measure | Count | Rate |
|---|---|---|
| Strip readable | ${s.readable}/${s.total} | ${pct(s.rates.readable)} |
| Brand name read correctly | ${s.brandRead}/${s.total} | ${pct(s.rates.brandRead)} |
| Printed composition read correctly | ${s.compositionRead}/${s.total} | ${pct(s.rates.compositionRead)} |
| Verified against the database | ${s.outcomes.verified ?? 0}/${s.total} | ${pct(s.rates.verified)} |

## Outcomes

${Object.entries(s.outcomes).map(([k, v]) => `- \`${k}\`: ${v}`).join('\n')}

## Per photo

| Photo | Outcome | Brand read | Composition read |
|---|---|---|---|
${scores.map(x => `| ${x.file} | ${x.outcome} | ${x.brandRead ? 'yes' : 'no'} | ${x.compositionRead ? 'yes' : 'no'} |`).join('\n')}
`
fs.mkdirSync('docs/eval/strips', { recursive: true })
fs.writeFileSync('docs/eval/strips/report.md', report)
console.log('\nWrote docs/eval/strips/report.md')
