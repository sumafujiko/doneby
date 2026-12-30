// "finished this morning": the part of the day, where the exact time isn't known.
import type { DayPart } from '../core/types'
import { tx } from './settings/lang'

export const partName = (p: DayPart) => tx(p)
