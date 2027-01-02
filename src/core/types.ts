// Data shapes stored in localStorage / the Claude db. Field names never change (see docs/SPEC.md §5).
import type { BreakKind } from './breaks'
import type { Known, KnownBy } from './honest'
import type { Lang } from './i18n'
import type { Module, TaskType, TimeKind, Value } from './format'
import type { SavedPlan, TreeGroup } from './plans'
import type { PomoLens } from './pomodoro'
import type { AutoSide } from './timeline'

export type Size = 'minor' | 'mid' | 'major' | 'xl'
export type SoundPack = 'chime' | 'pixel' | 'wood' | 'mute' // small, medium, big, anchor (xl)
export type Side = 'L' | 'R'
export type Status = 'todo' | 'done' | 'dropped'

/** One step in a card's checklist (alternative to reps). */
export interface CheckItem {
  t: string
  ok?: boolean
}

/** One card in a day. */
/** "finished this morning" */
export type DayPart = 'morning' | 'midday' | 'afternoon' | 'evening' | 'night'

export interface Item {
  id: string
  k: string // library key, or 'c' for a custom item
  t: string
  m: number // minutes (per rep for rep cards)
  /** the usual length that was filled in as `m` (core/usual.ts); once `m` is something else, somebody chose it */
  est?: number
  w: Size
  skin?: 'rarity' // optional look: tier colour by size (small grey, medium blue, big purple)
  dim?: { w: number; h: number } // old fine-tuning (no longer used: the leaf now takes its grid shape)
  /** pinned start time (ms, today): the leaf stays at this clock time; unpinned leaves flow around it */
  at?: number
  grid?: [number, number] // leaf shape on the 4×4 grid: columns × rows (its squares decide the size)
  ic: string
  d?: string
  side?: Side
  reps?: number
  repsDone?: number
  repLog?: number[]
  status: Status
  /** a short label for this instance, e.g. the book for Reading (saved per activity in Settings.tags) */
  tag?: string
  /** the tag's optional link (http/https) */
  tagUrl?: string
  /** the tag's lasting id (core/tags.ts); its name may have changed since */
  tagId?: string
  doneAt?: number
  early?: boolean
  startAt?: number | null
  /** put aside for something else while its clock had run: how long (ms), in which set, after how many focus rounds */
  held?: { ms: number; set: number; rounds?: number }
  gb?: number // break before this card, overrides the day's gap
  gbt?: BreakKind // optional recovery/break type before this card (Phase 8)
  /** the break the app itself put before it (core/rests.ts) */
  /** 1: it came after done by when it was ticked, so it is no part of the progress */
  aft?: number
  gbl?: number
  rest?: number // minutes of rest between this card's reps, overrides Settings.rest
  shrunk?: boolean
  orig?: Partial<Item>
  pushed?: number | boolean // times moved to later today (true in old data)
  reason?: string
  stoppedEarly?: boolean // a rep card ended before all its reps
  droppedAt?: number
  extra?: boolean
  /** module field values, e.g. { book: 'Example Book' } (doneby format) */
  values?: Record<string, Value>
  /** optional tree group label (Phase 7), e.g. 'Morning routine' */
  group?: string
  /** unique group instance id on a day so consecutive runs split and separate cleanly */
  groupId?: string
  /** optional checklist steps (alternative to reps) */
  checks?: CheckItem[]
  /** unfinished new leaf saved in the plan until the user picks an activity or removes it */
  draft?: boolean
  /** the colour a task was given before colours meant priority; only a look (see prio) */
  rar?: string
  /** its priority and colour: anchor (main thing today), keystone (important), steady (must-do) or routine (free or
   *  optional). Unset on tasks from before 30 December 2026: they keep the look and the finish time they had. */
  prio?: string
  /** optional, or not, where its colour says otherwise: the colour it had when that was said comes along. Another colour
   *  since then (an older doneby gave it one) means what colours meant there: grey is optional (core/kind.ts) */
  free?: [on: boolean, prio: string]
  /** tick or counter (core/taskType.ts typeOf); sets come from `reps`, and unset is a timer */
  type?: TaskType
  /** a counter's goal, what it counts, and how far it is: 50 cards, 12 done */
  goal?: number
  unit?: string
  count?: number
  /** how its time works (core/kind.ts): clock, open or fill; unset is the way tasks always worked */
  kind?: TimeKind
  /** the named part of the day it belongs to (Day.blocks) */
  block?: string
  /** id of the task this one is done during (a podcast during a walk; core/inside.ts) */
  parent?: string
  /** a soft start time (ms), "around 19:00": never earlier, never late; it moves on with the plan */
  around?: number
  /** the soft start time the app gave it because such a thing waits for its hour (core/sense.ts); once `around` is
   *  something else, somebody said it */
  laid?: number
  /** a soft end (ms), "until about 14:00": it takes the time until then */
  until?: number
  /** the soft time has come and was offered once */
  nudged?: boolean
  /** done, and only roughly known when: a part of the day */
  doneAbout?: DayPart
  /** its importance was guessed by an AI; a tap settles it */
  prioGuess?: boolean
  /** what it counts as, put right by hand: activity id → how many, with details (core/counters.ts) */
  counted?: Record<string, { n: number; values?: Record<string, Value> }>
  /** who it is done with, each with a lasting id (core/details.ts); how a name reads now is in Settings.tags */
  with?: NameRef[]
  /** where it is done */
  place?: NameRef
  /** things that go with it and count once it is done, such as a coffee: activity id → how many (core/counters.ts) */
  linked?: Linked
  /** how long it took, as the person said it: minutes, 0 when they don't know. Never measured time (core/effort.ts) */
  reported?: number
  /** where its times come from when they weren't measured: said, worked out, guessed or unknown (core/honest.ts) */
  known?: Known
  /** written down after it was done, not planned before: no trophy and no streak comes from it (core/logged.ts) */
  logged?: boolean
  /** added again after something here was deleted, UTC ms (core/deleted.ts) */
  since?: number
  /** ticked, and without a length in the plan: brushing teeth, the bin (core/meal.ts) */
  quick?: boolean
  /** a meal that was not cooked: takeaway or eating out. Cooked is the cooking inside it */
  made?: Made
  /** inside a meal: so many minutes of cooking before it is eaten */
  lead?: number
}

/** How a meal came about (core/meal.ts). Unset: nobody said. */
export type Made = 'cooked' | 'takeaway' | 'out'

/** A person or a place: its lasting id, and its name when it was written down. */
export interface NameRef {
  id: string
  t: string
}
export type Linked = Record<string, { n: number; values?: Record<string, Value> }>

export interface Cup {
  t: number
  w: string
  dr?: string
  p: number
  /** see Item.since */
  since?: number
}

/** One tap on the + of something that is counted (core/counters.ts); coffees are cups. `id` is its activity. */
export interface Tap {
  t: number
  id: string
  n?: number
  values?: Record<string, Value>
  /** see Item.since */
  since?: number
}

/** Something logged beside the plan, such as weight (core/trackers.ts); its values are events. */
export interface Tracker {
  id: string
  name: string
  icon?: string
  type: 'number' | 'count' | 'yes'
  /** one value a day (a new one corrects it), or as many as happen */
  per: 'day' | 'many'
  unit?: string
  /** switched on: it is in the quick log */
  on?: boolean
  /** its values are what this counts already (core/counters.ts) */
  counter?: string
}

export interface Day {
  date: string
  items: Item[]
  coffee: Cup[]
  taps?: Tap[]
  wrap?: { raw?: string; tidy?: string; note?: string }
  brief?: { note?: string }
  gap?: number
  startedAt?: number
  plannedEnd?: number
  /** the person said that this is it for today (core/logged.ts) */
  endedAt?: number
  wokeAt?: number
  /** how that is known, while it is still this time (core/honest.ts) */
  wokeBy?: [KnownBy, number]
  /** optional 24-hour plan start time (epoch ms today) for hypothetical/earlier Edit-mode planning */
  planStart?: number
  bed?: number
  /** edit (arrange the plan) or play (live the day); unset: play once the day has started */
  mode?: 'edit' | 'play'
  v3?: number
  v4?: number
  /** the parts of the day with their own done-by; unset: the day is one part, as before */
  blocks?: Block[]
  /** the task the done/ mark was put after by hand (core/doneBy.ts) */
  doneAfter?: string
  /** tapped together and not put in order by anybody yet: the app may lay it out (core/sense.ts) */
  tapped?: boolean
  /** see Item.since */
  since?: number
}

/** A named part of a day: Work until 17:00, Must-dos, Free time. Items point at it with `block`. */
export interface Block {
  name: string
  /** must: decides the big number. free: never late, never moves it. work: its own small line */
  role: 'must' | 'free' | 'work'
  /** the time it should be done by, "HH:MM" (past 24 after midnight) */
  by?: string
}

/** A built-in card in the library. `s` is the smaller version: [title, minutes]. */
export interface CardDef {
  t: string
  m: number
  w: Size
  ic: string
  d: string
  s?: [string, number]
  reps?: number
  type?: TaskType
  kind?: TimeKind
  rar?: string
}

/** A card template (in the "yours" library, or the user's default day). */
export interface CardTpl {
  k?: string
  id?: string
  t: string
  m: number
  w?: Size
  ic?: string
  d?: string
  side?: Side
  reps?: number
  extra?: boolean
  values?: Record<string, Value>
  gb?: number
  gbt?: BreakKind
  rest?: number
  group?: string
  checks?: string[]
  /** see Item.rar and Item.prio */
  rar?: string
  prio?: string
  /** optional, where the colour says otherwise: see Item.free */
  free?: boolean
  /** see Item.type */
  type?: TaskType
  goal?: number
  unit?: string
  tag?: string
  tagUrl?: string
  tagId?: string
  /** see Item.est */
  est?: number
  /** somebody chose its length: the usual one never replaces it */
  typed?: boolean
  /** see Item.kind and Item.block */
  kind?: TimeKind
  block?: string
  /** a fixed start time on whatever day it is used: "HH:MM", counting on past 24 after midnight ("25:30") */
  atHm?: string
  /** its soft times, the same way: see Item.around and Item.until */
  aroundHm?: string
  untilHm?: string
  /** a bundle: what is done during it (Item.parent once it is on a day). One level deep */
  inside?: CardTpl[]
  /** only in a bundle that was saved on purpose: see Item.with, Item.place and Item.linked */
  with?: NameRef[]
  place?: NameRef
  linked?: Linked
}

export interface Cafe {
  n: string
  p: number
}

/** A saved tag: its label and an optional link. */
export interface TagEntry {
  t: string
  u?: string
  /** its lasting id; unset: the one its name gives (core/tags.ts tagIdFor) */
  id?: string
  /** ids of tags that were merged into this one */
  ids?: string[]
}

export interface Settings {
  reps: number
  /** saved tag labels per activity (tagKey), newest first; people and places under '@who' and '@place' */
  tags?: Record<string, (string | TagEntry)[]>
  /** older switch for free time on the tree; freeView wins when set */
  freeOff?: boolean
  cafes: Cafe[]
  cafesV?: number
  lastCafe: string
  theme: string
  /** the background of Play until 0.9: kept where it was saved, and not read any more */
  playBg?: string
  /** the theme: background, header and profile icon in one (core/looks.ts) */
  look?: string
  /** the old tree styles and palettes: kept as they were saved, no longer read (there is one tree, `look` colours it) */
  treeStyle?: string
  treeTheme?: string
  /** global rarity look on/off for the tree (Phase 5) */
  rarity?: boolean
  scheme: 'system' | 'light' | 'dark'
  motion?: 'smooth' | 'reduced' | 'full' | 'retro' // full/retro: old values, read as smooth
  /** completion sound pack: chime (Glass), pixel (Arcade), wood (Marimba), or mute */
  sound?: SoundPack
  /** false: doneby never vibrates */
  buzz?: boolean
  widgets: { coffee?: boolean; links?: boolean }
  lib: CardTpl[]
  libV?: number
  day?: CardTpl[]
  desc?: Record<string, string>
  listOpen?: boolean
  /** how the plan is shown, in Play and in Edit: as a tree (default), a timeline or a list */
  planView?: 'tree' | 'timeline' | 'list'
  /** the tree on phones: two-sided like on a PC (default), or compact, every leaf on one side */
  phoneTree?: 'tree' | 'compact'
  /** how leaves are labelled in the list panel: icon + name (default), name only, or icon only */
  listLabel?: 'both' | 'name' | 'icon'
  /** list panel columns the user hid: start time, length, size pips */
  listHide?: ('time' | 'len' | 'size')[]
  /** what counts for an activity: its time, or just that it is done. Only what differs from how it starts out */
  effort?: Record<string, 'timed' | 'done'>
  /** the colour somebody gave an activity; only what differs from how it starts out (core/colours.ts) */
  colours?: Record<string, string>
  /** optional trackers: the person's own, and which of the built-in ones are on */
  trackers?: Tracker[]
  /** user modules (imported or saved), doneby format */
  mods?: Module[]
  /** named reusable day plans (Phase 7) */
  plans?: SavedPlan[]
  /** reusable tree groups / activity bundles (Phase 7) */
  groups?: TreeGroup[]
  /** whether the first-time onboarding welcome has been seen/dismissed (Phase 8) */
  onboarded?: boolean
  /** display language: en, ja, or de (Phase 10) */
  lang?: Lang
  /** auto-side organization: alt (default), done-left, or done-right */
  autoSide?: AutoSide
  /** what the + on a leaf's corner does: a small menu, or one action straight away */
  leafPlus?: 'menu' | 'minutes' | 'rep' | 'after' // no longer used (the leaf + menu was removed); kept for old data
  /** default minutes of rest between a card's reps (a card's own `rest` overrides it); 5 if unset */
  rest?: number
  /** minutes between tasks on a new day, when somebody chose a length; without it there are none (core/rests.ts) */
  gap?: number
  /** the NOW card is shown full size (it starts as one compact line while planning) */
  nowOpen?: boolean
  /** developer ticks: tick cards and reps straight from the plan and the list, for testing */
  dev?: boolean
  /** the landing page's Get started has been pressed (new-user flow) */
  landed?: boolean
  /** what the user uses doneby for (gym, reading, running…): suggests starter tasks; presets later */
  purposes?: string[]
  /** nearest city id (core/sun.ts CITIES), for sunrise and sunset */
  city?: string
  /** optional IANA time zone string (supplements city) */
  tz?: string
  /** show leaves after dark as night (needs a city); on unless false */
  sky?: boolean
  /** Focus goes quiet by itself a while after a timed task was started (features/now/deepFocus.ts); on unless false */
  deep?: boolean
  /** track the wake-up time (the wake-up header); on unless false */
  wake?: boolean
  /** approximate usual wake-up time, "HH:MM" (pairs with bedtime for Day scale and interactive clock) */
  wakeTime?: string
  /** when the user expects to go to bed, "HH:MM": each day's bedtime unless the day sets its own */
  bedtime?: string
  /** how the tree is drawn: fit (the overview), hour (true to time), day (24 hours fitted to the screen) */
  zoom?: 'fit' | 'hour' | 'day'
  /** older choice of a scale for the tree of Focus: the timeline took its place */
  focusZoom?: 'fit' | 'hour'
  /** show the free-time filter on the tree (bands over each real free stretch); see freeShown() */
  freeView?: boolean
  /** what was asked once and never again, and when: 'think' (feedback), 'home' (the home screen) */
  asked?: Record<string, number>
  /** the AI that was opened last from the plan sheet (core/talk.ts) */
  ai?: string
  /** what a new user was told so far, and when (core/tips.ts); unset for someone who was here before */
  tips?: Record<string, number>
  /** the first visit: 'done' once finished or skipped (older versions saved a step) */
  quest?: number | 'done'
  /** play mode shows the spine to scale (edit mode always does); off: the compact overview */
  playScale?: boolean
  /** equipped wake-up pixel sprite id (retired; kept for saved-settings compatibility) */
  wakeSprite?: string
  /** equipped finish pixel sprite id (retired; kept for saved-settings compatibility) */
  finishSprite?: string
  /** equipped original companion id ('koma' | 'tomo' | 'pip') */
  companion?: string
  /** equipped custom pixel profile icon id (unset = Google photo or default person icon) */
  avatar?: string
  /** equipped unlocked rank title (unset = current level's default rank title) */
  rankTitle?: string
  /** visible chart ids on the Stats screen (unset = all charts shown) */
  statsCards?: string[]
  /** one-time migration flag for adding Goodreads to saved Reading module links */
  goodreadsV?: number
  /** activity id → its long tasks go in focus rounds (true) or in one go (false); unset was never asked */
  inRounds?: Record<string, boolean>
  /** Pomodoro lengths in minutes, and rounds before the long break; 25/5/15 after 4 if unset */
  pomo?: Partial<PomoLens>
  /** started afresh after everything was deleted, UTC ms (core/deleted.ts) */
  since?: number
  /** starred activity ids shown first in the library picker */
  favs?: string[]
  /** recently added activity ids (newest first) */
  recent?: string[]
}

export interface Timer {
  date: string
  id: string
  acc: number
  run: number | null
  rang: boolean
  warned?: boolean
  /** focus rounds finished, for a clock task longer than one (core/kind.ts roundsOf) */
  rounds?: number
}
