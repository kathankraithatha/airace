/* global Buffer, __dirname */
/**
 * Generates AirRace AI brand images into assets/ with no image dependencies.
 * Run: node scripts/generate-brand-assets.js
 * Design: night-sky gradient, a cyan "cloud" disc and an amber "device" disc
 * racing toward each other. Colours match src/ui/theme.ts.
 */
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const typeBuf = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])))
  return Buffer.concat([len, typeBuf, data, crc])
}

const encodePng = (size, pixel) => {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  let o = 0
  for (let y = 0; y < size; y++) {
    raw[o++] = 0
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x / size, y / size)
      raw[o++] = r
      raw[o++] = g
      raw[o++] = b
      raw[o++] = a
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

const CLOUD = hex('#5EE2FF')
const DEVICE = hex('#FFB547')
const NAVY_TOP = hex('#13204A')
const NAVY_BOTTOM = hex('#070B1A')

/** Two discs racing toward each other, drawn in unit coordinates. `scale` shrinks it for safe zones. */
const discs = (u, v, scale) => {
  const cx = 0.5
  const cy = 0.5
  const r = 0.2 * scale
  const dCloud = Math.hypot(u - (cx - 0.13 * scale), v - cy)
  const dDevice = Math.hypot(u - (cx + 0.13 * scale), v - cy)
  const aCloud = Math.max(0, Math.min(1, (r - dCloud) * 900))
  const aDevice = Math.max(0, Math.min(1, (r - dDevice) * 900))
  return { aCloud, aDevice }
}

const icon = (u, v) => {
  const bg = mix(NAVY_TOP, NAVY_BOTTOM, v)
  const { aCloud, aDevice } = discs(u, v, 1)
  let c = [bg[0], bg[1], bg[2]]
  if (aCloud > 0) c = mix(c, CLOUD, aCloud)
  if (aDevice > 0) c = mix(c, DEVICE, aDevice)
  return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), 255]
}

const adaptive = (u, v) => {
  const { aCloud, aDevice } = discs(u, v, 0.6)
  if (aCloud <= 0 && aDevice <= 0) return [0, 0, 0, 0]
  let c = [0, 0, 0]
  let a = 0
  if (aCloud > 0) {
    c = mix(c, CLOUD, aCloud)
    a = Math.max(a, aCloud)
  }
  if (aDevice > 0) {
    c = mix(c, DEVICE, aDevice)
    a = Math.max(a, aDevice)
  }
  return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), Math.round(a * 255)]
}

const splash = (u, v) => {
  const { aCloud, aDevice } = discs(u, v, 0.8)
  let c = [7, 11, 26]
  if (aCloud > 0) c = mix(c, CLOUD, aCloud)
  if (aDevice > 0) c = mix(c, DEVICE, aDevice)
  return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), 255]
}

const out = path.join(__dirname, '..', 'assets')
const write = (name, size, fn) => {
  fs.writeFileSync(path.join(out, name), encodePng(size, fn))
  console.log(`wrote assets/${name} (${size}px)`)
}
write('icon.png', 1024, icon)
write('adaptive-icon.png', 1024, adaptive)
write('splash-icon.png', 512, splash)
write('favicon.png', 48, icon)
