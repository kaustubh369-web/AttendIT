import type { DraftSlot } from '../../types'

export const MAX_BYTES = 10 * 1024 * 1024

/** Returns why a file can't be used, or null. Checks the first bytes, not just the name. */
export async function fileProblem(file: File): Promise<string | null> {
  if (file.size >= MAX_BYTES) return `That picture is ${(file.size / 1048576).toFixed(1)} MB. Use one under 10 MB.`
  const b = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
  const jpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  return png || jpg ? null : 'Use a PNG or JPG picture of your timetable.'
}

export async function readTimetable(file: File, onProgress: (f: number) => void): Promise<DraftSlot[]> {
  const { readOnDevice } = await import('./ocr')
  return readOnDevice(file, onProgress)
}
