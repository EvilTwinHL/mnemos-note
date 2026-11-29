import { tt } from './i18n'
// Мінімальна робота з ZIP: запис (без стиснення) і читання окремого файлу (для .docx).

const crcTable = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function dosDateTime(d: Date): { time: number; date: number } {
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  }
}

export interface ZipFile {
  name: string
  data: Uint8Array
  date: Date
}

export function makeZip(files: ZipFile[]): Blob {
  const enc = new TextEncoder()
  const parts: BlobPart[] = []
  const central: BlobPart[] = []
  let offset = 0
  let centralSize = 0
  for (const f of files) {
    const name = enc.encode(f.name)
    const crc = crc32(f.data)
    const len = f.data.length
    const { time, date } = dosDateTime(f.date)

    const lh = new DataView(new ArrayBuffer(30))
    lh.setUint32(0, 0x04034b50, true)
    lh.setUint16(4, 20, true)
    lh.setUint16(6, 0x0800, true) // імена у UTF-8
    lh.setUint16(10, time, true)
    lh.setUint16(12, date, true)
    lh.setUint32(14, crc, true)
    lh.setUint32(18, len, true)
    lh.setUint32(22, len, true)
    lh.setUint16(26, name.length, true)
    parts.push(lh.buffer, name as BlobPart, f.data as BlobPart)

    const ch = new DataView(new ArrayBuffer(46))
    ch.setUint32(0, 0x02014b50, true)
    ch.setUint16(4, 20, true)
    ch.setUint16(6, 20, true)
    ch.setUint16(8, 0x0800, true)
    ch.setUint16(12, time, true)
    ch.setUint16(14, date, true)
    ch.setUint32(16, crc, true)
    ch.setUint32(20, len, true)
    ch.setUint32(24, len, true)
    ch.setUint16(28, name.length, true)
    ch.setUint32(42, offset, true)
    central.push(ch.buffer, name as BlobPart)
    centralSize += 46 + name.length
    offset += 30 + name.length + len
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, centralSize, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' })
}

async function inflate(data: Uint8Array, max = Infinity): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  if (max === Infinity) return new Uint8Array(await new Response(stream).arrayBuffer())
  const reader = stream.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > max) {
      await reader.cancel()
      throw new Error('too big')
    }
    parts.push(value)
  }
  return new Uint8Array(await new Blob(parts as BlobPart[]).arrayBuffer())
}

export interface ZipEntry {
  name: string
  read: () => Promise<Uint8Array>
}

/** Усі файли ZIP (без папок); вміст розпаковується лише коли його просять */
export function listZip(buf: ArrayBuffer): ZipEntry[] {
  const view = new DataView(buf)
  const bytes = new Uint8Array(buf)
  let eocd = -1
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error(tt('Файл не схожий на ZIP-архів'))
  const count = view.getUint16(eocd + 10, true)
  let p = view.getUint32(eocd + 16, true)
  const dec = new TextDecoder()
  const out: ZipEntry[] = []
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break
    const method = view.getUint16(p + 10, true)
    const csize = view.getUint32(p + 20, true)
    const nlen = view.getUint16(p + 28, true)
    const elen = view.getUint16(p + 30, true)
    const clen = view.getUint16(p + 32, true)
    const off = view.getUint32(p + 42, true)
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen))
    p += 46 + nlen + elen + clen
    if (name.endsWith('/')) continue
    out.push({
      name,
      read: async () => {
        const start = off + 30 + view.getUint16(off + 26, true) + view.getUint16(off + 28, true)
        const data = bytes.subarray(start, start + csize)
        if (method === 0) return data.slice()
        if (method === 8) return inflate(data)
        throw new Error(tt('Непідтримуваний спосіб стиснення у файлі'))
      },
    })
  }
  return out
}

/** Витягує один файл із ZIP; null, якщо такого файлу немає. max: більший за стільки байтів не розпаковується (помилка) */
export async function readZipEntry(buf: ArrayBuffer, wanted: string, max = Infinity): Promise<Uint8Array | null> {
  const view = new DataView(buf)
  const bytes = new Uint8Array(buf)
  let eocd = -1
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error(tt('Файл не схожий на документ Word (.docx)'))
  const count = view.getUint16(eocd + 10, true)
  let p = view.getUint32(eocd + 16, true)
  const dec = new TextDecoder()
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break
    const method = view.getUint16(p + 10, true)
    const csize = view.getUint32(p + 20, true)
    const nlen = view.getUint16(p + 28, true)
    const elen = view.getUint16(p + 30, true)
    const clen = view.getUint16(p + 32, true)
    const off = view.getUint32(p + 42, true)
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen))
    if (name === wanted) {
      const start = off + 30 + view.getUint16(off + 26, true) + view.getUint16(off + 28, true)
      const data = bytes.subarray(start, start + csize)
      if (method === 0) return data.slice()
      if (method === 8) return inflate(data, max)
      throw new Error(tt('Непідтримуваний спосіб стиснення у файлі'))
    }
    p += 46 + nlen + elen + clen
  }
  return null
}
