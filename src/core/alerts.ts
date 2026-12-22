// Pure tab-title formatting helpers for live rep and rest countdowns.
// Zero-DOM so node --test can run it directly.

export const BASE_TAB_TITLE = 'doneby'

export interface TabTitleInput {
  kind: 'timer' | 'rest' | 'idle'
  remMs?: number
  taskTitle?: string
  fmt: (ms: number) => string
}

/** Format the browser tab title while a rep or rest timer is running, or restore `doneby`. */
export function formatTabTitle(input: TabTitleInput): string {
  if ((input.kind === 'timer' || input.kind === 'rest') && typeof input.remMs === 'number') {
    const label = (input.taskTitle || '').trim() || 'Activity'
    return input.fmt(input.remMs) + ' · ' + label + ' · ' + BASE_TAB_TITLE
  }
  return BASE_TAB_TITLE
}
