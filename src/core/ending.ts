// When something ends, the person decides what comes next. Which choices make sense at which moment, in the order of
// importance (a phone shows only the first two on a notification). Pure, zero-DOM.
/** run: a task is going on · up: its time is over · choose: something was finished (or not begun yet) · rest: a break is
 *  running · over: the break is over */
export type Moment = 'run' | 'up' | 'choose' | 'rest' | 'over'
/** done: task (or set) complete · more: +10 min · break: start a break · go: start the next task, set or round */
export type Choice = 'done' | 'more' | 'break' | 'go'

export const CHOICES: Record<Moment, readonly Choice[]> = {
  run: ['done', 'more'],
  up: ['done', 'more', 'break'],
  choose: ['break', 'go'],
  rest: ['go', 'more'],
  over: ['go', 'more'],
}

/** `begun`: the task it leads back to is under way already, so it can be finished too. `fixed`: its length can't grow. */
export function choicesAt(m: Moment, o: { begun?: boolean; fixed?: boolean } = {}): Choice[] {
  const out = [...CHOICES[m]].filter(c => !(o.fixed && c === 'more' && (m === 'run' || m === 'up')))
  if (o.begun && (m === 'choose' || m === 'over')) out.push('done')
  return out
}

/** Minutes a break has to last to go on for `more` from now, once it is over; else simply that much longer. */
export const longer = (minutes: number, passedMs: number, more: number) =>
  Math.max(minutes, Math.ceil(passedMs / 60_000)) + more
