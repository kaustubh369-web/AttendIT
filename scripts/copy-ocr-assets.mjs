// The timetable reader (tesseract.js) runs in the browser. Its worker, engine and
// English data are served from our own site, so no third-party CDN is involved.
import { cpSync, mkdirSync } from 'node:fs'
const nm = 'node_modules'
mkdirSync('public/ocr', { recursive: true })
const files = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
  ...['', '-simd', '-relaxedsimd'].map((v) => [`tesseract.js-core/tesseract-core${v}-lstm.wasm.js`, `tesseract-core${v}-lstm.wasm.js`]),
]
for (const [from, to] of files) cpSync(`${nm}/${from}`, `public/ocr/${to}`)
