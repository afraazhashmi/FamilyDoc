/**
 * Builds the CSV files and report that db/seed/004_cdci_load.sql loads.
 *
 * Usage:
 *   npx vite-node scripts/build-cdci-load.mjs <cdci-flat-file-dir> [out-dir]
 *
 * <cdci-flat-file-dir> holds BrandMaster.txt, GenericMaster.txt and SupplierMaster.txt
 * from the Common Drug Codes for India (Flat Files Package). out-dir defaults to
 * db/generated, which is git-ignored.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseTsv } from '../src/lib/meds/cdci/tsv.js'
import { buildLoadSet } from '../src/lib/meds/cdci/build-load-set.js'
import { toCsv } from '../src/lib/meds/cdci/csv.js'

const [inDir, outDir = 'db/generated'] = process.argv.slice(2)
if (!inDir) {
  console.error('usage: vite-node scripts/build-cdci-load.mjs <cdci-flat-file-dir> [out-dir]')
  process.exit(2)
}

const read = name => parseTsv(readFileSync(join(inDir, `${name}.txt`), 'utf8'))

const { salts, brands, brandSalts, report } = buildLoadSet({
  brands: read('BrandMaster'),
  generics: read('GenericMaster'),
  suppliers: read('SupplierMaster'),
})

mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, 'cdci_salts.csv'), toCsv(salts.map(name => ({ name })), ['name']))
writeFileSync(
  join(outDir, 'cdci_brands.csv'),
  toCsv(brands, ['cdciId', 'name', 'normalizedName', 'manufacturer', 'doseForm'])
)
writeFileSync(
  join(outDir, 'cdci_brand_salts.csv'),
  toCsv(brandSalts, ['cdciId', 'saltName', 'strengthMg', 'unit'])
)
writeFileSync(join(outDir, 'cdci_report.json'), JSON.stringify(report, null, 2) + '\n')

console.log(JSON.stringify(report, null, 2))
