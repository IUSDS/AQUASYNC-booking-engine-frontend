/**
 * A QR code encoder (ISO/IEC 18004) — byte mode, versions 1–10, error
 * correction M (falling back to L for longer text). Enough for a booking link
 * printed on a brochure or a dock sign, with no library and no request.
 *
 * Returns the module grid (true = dark), without the quiet zone; the caller
 * draws it. The mask is the one with the lowest penalty, as the standard asks.
 */

/** Per version: total codewords, then per level the EC codewords per block and the block groups [count, data codewords]. */
const VERSIONS = [
  null,
  { total: 26, align: [], M: [10, [[1, 16]]], L: [7, [[1, 19]]] },
  { total: 44, align: [6, 18], M: [16, [[1, 28]]], L: [10, [[1, 34]]] },
  { total: 70, align: [6, 22], M: [26, [[1, 44]]], L: [15, [[1, 55]]] },
  { total: 100, align: [6, 26], M: [18, [[2, 32]]], L: [20, [[1, 80]]] },
  { total: 134, align: [6, 30], M: [24, [[2, 43]]], L: [26, [[1, 108]]] },
  { total: 172, align: [6, 34], M: [16, [[4, 27]]], L: [18, [[2, 68]]] },
  { total: 196, align: [6, 22, 38], M: [18, [[4, 31]]], L: [20, [[2, 78]]] },
  { total: 242, align: [6, 24, 42], M: [22, [[2, 38], [2, 39]]], L: [24, [[2, 97]]] },
  { total: 292, align: [6, 26, 46], M: [22, [[3, 36], [2, 37]]], L: [30, [[2, 116]]] },
  { total: 346, align: [6, 28, 50], M: [26, [[4, 43], [1, 44]]], L: [18, [[2, 68], [2, 69]]] },
]

/** The two format bits for each level. */
const LEVEL_BITS = { L: 1, M: 0 }

/** @param {number} x @param {number} y */
function gfMultiply(x, y) {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

/** The Reed–Solomon generator polynomial of this degree, highest term dropped. @param {number} degree */
function divisor(degree) {
  const result = new Array(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j], root)
      if (j + 1 < result.length) result[j] ^= result[j + 1]
    }
    root = gfMultiply(root, 0x02)
  }
  return result
}

/** @param {number[]} data @param {number[]} div */
function remainder(data, div) {
  const result = div.map(() => 0)
  for (const b of data) {
    const factor = b ^ /** @type {number} */ (result.shift())
    result.push(0)
    div.forEach((coef, i) => {
      result[i] ^= gfMultiply(coef, factor)
    })
  }
  return result
}

const dataCodewords = (/** @type {number} */ v, /** @type {'L'|'M'} */ level) =>
  VERSIONS[v][level][1].reduce((n, [count, len]) => n + count * len, 0)

/**
 * The smallest version and level that hold this many bytes, or null.
 *
 * @param {number} length
 * @returns {{ version: number, level: 'L' | 'M' } | null}
 */
function fit(length) {
  for (const level of /** @type {const} */ (['M', 'L'])) {
    for (let v = 1; v <= 10; v++) {
      const countBits = v < 10 ? 8 : 16
      if (4 + countBits + length * 8 <= dataCodewords(v, level) * 8) return { version: v, level }
    }
  }
  return null
}

/** Mode, count, data, terminator and padding, as codewords. @param {Uint8Array} bytes @param {number} v @param {'L'|'M'} level */
function encode(bytes, v, level) {
  /** @type {number[]} */
  const bits = []
  const put = (/** @type {number} */ value, /** @type {number} */ n) => {
    for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  put(0b0100, 4)
  put(bytes.length, v < 10 ? 8 : 16)
  bytes.forEach((b) => put(b, 8))
  const capacity = dataCodewords(v, level) * 8
  put(0, Math.min(4, capacity - bits.length))
  put(0, (8 - (bits.length % 8)) % 8)
  /** @type {number[]} */
  const words = []
  for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0))
  for (let pad = 0xec; words.length < capacity / 8; pad ^= 0xec ^ 0x11) words.push(pad)
  return words
}

/** Split into blocks, add each block's error correction, interleave. @param {number[]} words @param {number} v @param {'L'|'M'} level */
function interleave(words, v, level) {
  const [ec, groups] = VERSIONS[v][level]
  /** @type {number[][]} */
  const blocks = []
  let at = 0
  for (const [count, len] of groups) {
    for (let i = 0; i < count; i++) {
      blocks.push(words.slice(at, at + len))
      at += len
    }
  }
  const div = divisor(ec)
  const ecc = blocks.map((b) => remainder(b, div))
  /** @type {number[]} */
  const out = []
  const longest = Math.max(...blocks.map((b) => b.length))
  for (let i = 0; i < longest; i++) for (const b of blocks) if (i < b.length) out.push(b[i])
  for (let i = 0; i < ec; i++) for (const e of ecc) out.push(e[i])
  return out
}

/** @param {number} mask @param {number} x @param {number} y */
function masked(mask, x, y) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0
    case 1: return y % 2 === 0
    case 2: return x % 3 === 0
    case 3: return (x + y) % 3 === 0
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0
    default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
  }
}

/** The standard's four penalty rules, summed. @param {boolean[][]} m */
function penalty(m) {
  const size = m.length
  let score = 0
  const lines = []
  for (let i = 0; i < size; i++) {
    lines.push(m[i])
    lines.push(m.map((row) => row[i]))
  }
  const finderA = [true, false, true, true, true, false, true, false, false, false, false]
  const finderB = [...finderA].reverse()
  for (const line of lines) {
    let run = 1
    for (let i = 1; i <= size; i++) {
      if (i < size && line[i] === line[i - 1]) run++
      else {
        if (run >= 5) score += 3 + (run - 5)
        run = 1
      }
    }
    for (let i = 0; i + 11 <= size; i++) {
      if (finderA.every((d, k) => line[i + k] === d) || finderB.every((d, k) => line[i + k] === d)) score += 40
    }
  }
  for (let y = 0; y + 1 < size; y++) {
    for (let x = 0; x + 1 < size; x++) {
      const c = m[y][x]
      if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) score += 3
    }
  }
  const dark = m.reduce((n, row) => n + row.filter(Boolean).length, 0)
  const total = size * size
  score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10
  return score
}

/**
 * The QR code for some text, or null when it's too long for version 10.
 *
 * @param {string} text
 * @returns {{ size: number, modules: boolean[][], version: number, level: 'L' | 'M', mask: number } | null}
 */
export function qrCode(text, { mask: forced = /** @type {number | null} */ (null) } = {}) {
  const bytes = new TextEncoder().encode(text)
  const chosen = fit(bytes.length)
  if (!chosen) return null
  const { version: v, level } = chosen
  const size = 17 + 4 * v
  const modules = Array.from({ length: size }, () => new Array(size).fill(false))
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false))
  const set = (/** @type {number} */ x, /** @type {number} */ y, /** @type {boolean} */ dark) => {
    modules[y][x] = dark
    fixed[y][x] = true
  }

  // Timing, finders with their separators, alignment.
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx
        const y = cy + dy
        const d = Math.max(Math.abs(dx), Math.abs(dy))
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4)
      }
    }
  }
  const align = VERSIONS[v].align
  align.forEach((ay, i) =>
    align.forEach((ax, j) => {
      const last = align.length - 1
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }),
  )

  const drawFormat = (/** @type {number} */ m) => {
    const data = (LEVEL_BITS[level] << 3) | m
    let rem = data
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const bits = ((data << 10) | rem) ^ 0x5412
    const bit = (/** @type {number} */ i) => ((bits >>> i) & 1) === 1
    for (let i = 0; i <= 5; i++) set(8, i, bit(i))
    set(8, 7, bit(6))
    set(8, 8, bit(7))
    set(7, 8, bit(8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i))
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i))
    set(8, size - 8, true)
  }
  drawFormat(0)

  if (v >= 7) {
    let rem = v
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const bits = (v << 12) | rem
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      set(a, b, dark)
      set(b, a, dark)
    }
  }

  // The data, in the zigzag from the bottom right, two columns at a time.
  const words = interleave(encode(bytes, v, level), v, level)
  let i = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const upward = ((right + 1) & 2) === 0
        const y = upward ? size - 1 - vert : vert
        if (!fixed[y][x] && i < words.length * 8) {
          modules[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1
          i++
        }
      }
    }
  }

  const apply = (/** @type {number} */ m) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && masked(m, x, y)) modules[y][x] = !modules[y][x]
  }
  let mask = forced ?? 0
  if (forced === null) {
    let best = Infinity
    for (let m = 0; m < 8; m++) {
      apply(m)
      drawFormat(m)
      const score = penalty(modules)
      if (score < best) {
        best = score
        mask = m
      }
      apply(m)
    }
  }
  apply(mask)
  drawFormat(mask)
  return { size, modules, version: v, level, mask }
}

/**
 * The dark modules as one SVG path, offset by a quiet zone — draw it in a
 * `viewBox` of `size + 2 * quiet`.
 *
 * @param {boolean[][]} modules
 * @param {number} [quiet]
 */
export function qrPath(modules, quiet = 4) {
  /** @type {string[]} */
  const parts = []
  modules.forEach((row, y) => row.forEach((dark, x) => dark && parts.push(`M${x + quiet} ${y + quiet}h1v1h-1z`)))
  return parts.join('')
}
