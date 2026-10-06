# Strip evaluation set

Photographs of real medicine strips with hand-written ground truth, used to measure
how often reading a strip and checking it against the database works.

## Collecting photos

- Photograph the printed side of the strip in ordinary room or daylight, the way a patient would.
- Aim for 30 or more strips: a spread of brands (Dolo, Combiflam, Azithral, Pan, Shelcal…),
  single-ingredient and combination products, foil and bottle labels, a few deliberately poor
  photos (glare, curved foil, slight blur). Poor photos are the point: they show where it fails.
- Keep photos out of git (they are large and may show batch numbers): put them in a local folder.
  Only `ground-truth.json` and `report.md` are committed.

## `ground-truth.json`

One entry per photo, written from the strip itself, not from the app:

    [
      { "file": "dolo650.jpg", "brand": "Dolo 650", "salts": [{ "name": "paracetamol", "mg": 650 }] },
      { "file": "combiflam.jpg", "brand": "Combiflam", "salts": [
        { "name": "ibuprofen", "mg": 400 }, { "name": "paracetamol", "mg": 325 } ] }
    ]

Use `"mg": null` when the strength is not printed in a mass unit (for example `mg/5ml`).

## Running

    npx vite-node scripts/eval-strips.mjs <photoDir> docs/eval/strips/ground-truth.json

This calls the real vision model (about one request per four seconds) and writes
`docs/eval/strips/report.md` with the readable, brand-read, composition-read and verified rates.
