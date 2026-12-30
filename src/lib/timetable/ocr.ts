import { parseTimetable, type Word } from './parse'

const asset = (name: string) => new URL(`ocr/${name}`, document.baseURI).href

/** Enlarge small pictures, drop colour and rub out the table lines, which otherwise read as letters. */
export async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const img = await createImageBitmap(file)
  const scale = Math.min(3, Math.max(0.2, 2400 / Math.max(img.width, img.height)))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, c.width, c.height)
  const px = g.getImageData(0, 0, c.width, c.height)
  const { data, width: w, height: h } = px
  const lum = new Uint8Array(w * h)
  let sum = 0
  for (let i = 0; i < lum.length; i++) sum += lum[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11
  // White text on a dark timetable reads better the other way round.
  if (sum / lum.length < 110) for (let i = 0; i < lum.length; i++) lum[i] = 255 - lum[i]

  const line = new Uint8Array(w * h)
  const maxThick = Math.max(4, Math.round(6 * scale))
  const sweep = (outer: number, inner: number, at: (o: number, i: number) => number, minRun: number) => {
    for (let o = 0; o < outer; o++)
      for (let i = 0, run = 0; i <= inner; i++) {
        if (i < inner && lum[at(o, i)] < 170) { run++; continue }
        if (run >= minRun) for (let k = i - run; k < i; k++) {
          // Only thin runs are lines; a thick one is a coloured cell.
          let t = 1
          for (let s = 1; s <= maxThick && o - s >= 0 && lum[at(o - s, k)] < 170; s++) t++
          for (let s = 1; s <= maxThick && o + s < outer && lum[at(o + s, k)] < 170; s++) t++
          if (t <= maxThick) line[at(o, k)] = 1
        }
        run = 0
      }
  }
  sweep(h, w, (y, x) => y * w + x, Math.round(w * 0.06))
  sweep(w, h, (x, y) => y * w + x, Math.round(h * 0.06))
  for (let i = 0; i < lum.length; i++) data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = line[i] ? 255 : lum[i]
  g.putImageData(px, 0, 0)
  return c
}

/** Reads the picture on the student's own device. Good with clean screenshots, weaker with photos. */
export async function readOnDevice(file: Blob, onProgress: (fraction: number) => void) {
  const { createWorker, PSM } = await import('tesseract.js')
  // Fetched here rather than by the worker, whose own download failures never reach us.
  const res = await fetch(asset('eng.traineddata.gz'))
  if (!res.ok) throw new Error(`Reading data: ${res.status}`)
  const dataUrl = URL.createObjectURL(await res.blob())
  let fail: (e: unknown) => void = () => {}
  const failed = new Promise<never>((_, reject) => { fail = reject })
  const starting = createWorker('eng', 1, {
    workerPath: asset('worker.min.js'), corePath: asset('').replace(/\/$/, ''), errorHandler: fail,
    // The worker adds a file name to this; after a # it is ignored.
    langPath: `${dataUrl}#`,
    logger: (m) => { if (m.status === 'recognizing text') onProgress(m.progress) },
  })
  const worker = await Promise.race([starting, failed])
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
    const { data } = await worker.recognize(await prepare(file), {}, { blocks: true, text: false })
    const words: Word[] = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)))
      .filter((w) => w.confidence > 25)
      .map((w) => ({ text: w.text, ...w.bbox }))
    return parseTimetable(words)
  } finally { URL.revokeObjectURL(dataUrl); await worker.terminate() }
}
