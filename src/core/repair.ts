// Reading a doneby file out of whatever text it arrives in: an AI's whole reply, a file with small mistakes, an answer
// that was cut off. Pure, no app imports, so plain Node can run it. What the data means is checked in format.ts.

export interface ReadResult {
  /** the parsed JSON, or undefined when there is none */
  value?: unknown
  /** small mistakes in the JSON were repaired */
  repaired: boolean
  /** the text ended before the JSON did */
  cut: boolean
  /** more than one plan was in the text: the last one was used */
  several: boolean
}

const CUT = Symbol('cut')
const OPEN = '"“”„«‘’\''
const CLOSERS: Record<string, string> = {
  '"': '"',
  "'": "'",
  '“': '”“"',
  '”': '”"',
  '„': '“”"',
  '«': '»',
  '‘': "’'",
  '’': "’'",
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** A JSON reader that forgives: comments, other quotes, bare keys, missing or extra commas, a missing end. */
class Loose {
  i: number
  cut = false
  readonly s: string
  constructor(s: string, at: number) {
    this.s = s
    this.i = at
  }
  /** past spaces and comments */
  ws() {
    for (;;) {
      while (this.i < this.s.length && /[\s\u00a0\ufeff]/.test(this.s[this.i])) this.i++
      if (this.s.startsWith('//', this.i) || this.s[this.i] === '#') {
        const n = this.s.indexOf('\n', this.i)
        this.i = n < 0 ? this.s.length : n
      } else if (this.s.startsWith('/*', this.i)) {
        const n = this.s.indexOf('*/', this.i)
        this.i = n < 0 ? this.s.length : n + 2
      } else return
    }
  }
  end() {
    this.cut = true
    return CUT
  }
  value(depth: number): unknown {
    if (depth > 60) throw new Error('too deep')
    this.ws()
    const c = this.s[this.i]
    if (c === undefined) return this.end()
    if (c === '{') return this.object(depth)
    if (c === '[') return this.array(depth)
    if (OPEN.includes(c)) return this.string()
    const time = /^\d{1,2}:\d{2}(?=[\s,}\]])/.exec(this.s.slice(this.i, this.i + 8))
    if (time) {
      this.i += time[0].length
      return time[0]
    }
    const m = /^[^\s,:{}[\]"“”]+/.exec(this.s.slice(this.i, this.i + 80))
    if (!m) throw new Error('unexpected ' + c)
    this.i += m[0].length
    if (this.i >= this.s.length) return this.end() // 4 may have been 45
    const w = m[0]
    if (/^(true|yes)$/i.test(w)) return true
    if (/^(false|no)$/i.test(w)) return false
    if (/^(null|none|undefined|nan)$/i.test(w)) return null
    if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(w)) return Number(w)
    // a bare word or length, up to the end of the member: big, 30 min
    const r = /^[^,{}[\]\n]*/.exec(this.s.slice(this.i))![0]
    this.i += r.length
    return (w + r).trim()
  }
  string(): unknown {
    const s = this.s,
      close = CLOSERS[s[this.i++]]
    let out = ''
    for (; this.i < s.length; this.i++) {
      const c = s[this.i]
      if (c === '\\') {
        const n = s[++this.i]
        if (n === undefined) break
        if (n === 'u') {
          const hex = s.slice(this.i + 1, this.i + 5)
          if (/^[0-9a-f]{4}$/i.test(hex)) {
            out += String.fromCharCode(parseInt(hex, 16))
            this.i += 4
          }
        } else out += ({ n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' } as Record<string, string>)[n] ?? n
      } else if (close.includes(c) && this.closes(this.i + 1)) {
        this.i++
        return out
      } else out += c
    }
    return this.end()
  }
  /** Does the text at `j` look like what follows a closing quote (and not the rest of a quoted sentence)? */
  closes(j: number) {
    const after = this.s.slice(j, j + 200),
      m = /^[ \t]*/.exec(after)![0].length,
      n = after[m]
    if (n === undefined || ',:}]\r\n'.includes(n) || after.startsWith('//', m) || after.startsWith('/*', m))
      return true
    return /^["“'][^"“”']*["”']\s*:/.test(after.slice(m)) // a missing comma before the next key
  }
  object(depth: number): unknown {
    this.i++
    const o: Record<string, unknown> = {}
    for (;;) {
      this.ws()
      const c = this.s[this.i]
      if (c === undefined) return this.end() && o
      if (c === '}') {
        this.i++
        return o
      }
      if (c === ',') {
        this.i++
        continue
      }
      if (c === ']') return o // a missing }
      let k: unknown
      if (OPEN.includes(c)) k = this.string()
      else {
        const m = /^[\p{L}\p{N}_$-]+/u.exec(this.s.slice(this.i, this.i + 80))
        if (!m) throw new Error('unexpected ' + c)
        this.i += m[0].length
        k = m[0]
      }
      if (k === CUT) return o
      this.ws()
      if (this.s[this.i] === undefined) return this.end() && o
      if (this.s[this.i] !== ':' && this.s[this.i] !== '=') throw new Error('no value for ' + String(k))
      this.i++
      const v = this.value(depth + 1)
      if (v === CUT) return o
      if (k !== '__proto__') o[String(k)] = v
      if (this.cut) return o
    }
  }
  array(depth: number): unknown {
    this.i++
    const a: unknown[] = []
    for (;;) {
      this.ws()
      const c = this.s[this.i]
      if (c === undefined) return this.end() && a
      if (c === ']') {
        this.i++
        return a
      }
      if (c === ',') {
        this.i++
        continue
      }
      if (c === '}') return a // a missing ]
      const v = this.value(depth + 1)
      if (v === CUT) return a
      a.push(v)
      if (this.cut) return a
    }
  }
}

const LIST = /^(items|tasks|activities|schedule|blocks)$/i
/** 3: has a plan, 2: other doneby data, 0: some other JSON. */
function worth(x: unknown): number {
  if (Array.isArray(x))
    return x.some(i => isObj(i) && /name|title|task|module/i.test(Object.keys(i).join())) ? 3 : 0
  if (!isObj(x)) return 0
  const keys = Object.keys(x)
  if (x.plan || Array.isArray(x.days) || keys.some(k => LIST.test(k) && Array.isArray(x[k]))) return 3
  return x.doneby || Array.isArray(x.modules) || x.format ? 2 : 0
}

interface Found {
  value: unknown
  worth: number
  repaired: boolean
  cut: boolean
}

function parseAt(s: string, at: number): (Found & { end: number }) | null {
  const p = new Loose(s, at)
  let value: unknown
  try {
    value = p.value(0)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  let strict = false
  try {
    JSON.parse(s.slice(at, p.i))
    strict = true
  } catch {
    /* it needed repairing */
  }
  return { value, worth: worth(value), repaired: !strict, cut: p.cut, end: p.i }
}

/** Find the doneby data in `text`. The last plan wins: an AI that corrects itself does so further down. */
export function readText(text: string): ReadResult {
  const s = text.trim()
  const none = { repaired: false, cut: false, several: false }
  if (!s) return none
  try {
    return { ...none, value: JSON.parse(s) }
  } catch {
    /* look closer */
  }
  const found: Found[] = []
  let tries = 0
  for (let i = 0; i < s.length && tries < 300; i++) {
    if (s[i] !== '{' && s[i] !== '[') continue
    tries++
    const f = parseAt(s, i)
    if (!f || !f.worth) continue
    found.push(f)
    i = Math.max(i, f.end - 1)
  }
  const plans = found.filter(f => f.worth === 3)
  const best = plans[plans.length - 1] || found[found.length - 1]
  if (!best) return none
  let value = best.value
  // activities given in a block of their own belong with the plan
  const mods = found.filter(
    f => f !== best && f.worth === 2 && isObj(f.value) && Array.isArray(f.value.modules),
  )
  if (mods.length && isObj(value) && !value.modules)
    value = { ...value, modules: mods.flatMap(f => (f.value as { modules: unknown[] }).modules) }
  return { value, repaired: best.repaired && !best.cut, cut: best.cut, several: plans.length > 1 }
}
