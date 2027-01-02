// What npm run holes says at its end. It passes only when there is no hole and everything that was found was looked at.
export interface Hole {
  kind: string
  at: string
  px: number
  what: string
  place: string
  /** the widths it was seen at, and the parts of the check (form/amount) */
  w: Iterable<number>
  in: Iterable<string>
}
export interface Unseen {
  place: string
  in: string
  why: string
}
export function report(list: Hole[], unseen: Unseen[], states: number): { text: string; code: 0 | 1 } {
  const out = list.map(
    f =>
      `${f.kind.padEnd(18)} ${String(f.px).padStart(4)}px  ${[...f.w]
        .sort((a, b) => a - b)
        .join(',')
        .padEnd(24)} ${f.place}\n${' '.repeat(26)}${f.at}  "${f.what}"  (${[...f.in].join(' ')})`,
  )
  if (unseen.length)
    out.push(
      `\nNot seen, so this is no answer yet (${unseen.length}):`,
      ...unseen.map(u => `  ${u.in}  ${u.place}: ${u.why}`),
    )
  const n = list.length,
    say = n
      ? n + (n === 1 ? ' hole' : ' holes')
      : unseen.length || !states
        ? 'No hole in what was seen'
        : 'No holes'
  out.push(
    `\n${say}: ${states} different screens and sheets${unseen.length ? ', ' + unseen.length + ' not seen' : ''}`,
  )
  return { text: out.join('\n'), code: n || unseen.length || !states ? 1 : 0 }
}
