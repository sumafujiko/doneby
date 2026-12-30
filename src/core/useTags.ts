// Tags as the person uses them: put one on a task, rename it, merge two. The rules are in tags.ts; here they meet the
// saved settings.
import { readMarks } from './erase'
import { title } from './plan'
import { S } from './state'
import { saveSet } from './store'
import { entryId, mergeTag, renameTag, savedTags, tagIndex, tagKey, useTag } from './tags'
import type { Item, TagEntry } from './types'

/** The tags to choose from for an activity (its key, see tagKey). */
export const tagsFor = (key: string) =>
  savedTags(S.set.tags && S.set.tags[key], key.startsWith('t:') ? undefined : key)

const keep = (key: string, list: TagEntry[]) => {
  S.set.tags = { ...(S.set.tags || {}), [key]: list }
  saveSet()
}
/** Put a tag on a task and remember it for its activity. The caller saves the day. */
export function putTag(it: Item, e: TagEntry) {
  const key = tagKey(it, title(it)),
    marks = readMarks(),
    used = useTag(tagsFor(key), key, e, id => tagIndex(S.set.tags).has(id) || !!marks['tag:' + id])
  it.tag = used.entry.t
  it.tagId = used.entry.id
  if (e.u) it.tagUrl = e.u
  else delete it.tagUrl
  keep(key, used.list)
}
/** `now`: how it reads until now, for a tag that is on tasks but was never saved. */
export function renameSaved(key: string, id: string, name: string, now: { name: string }) {
  const list = tagsFor(key)
  if (!list.some(e => entryId(key, e) === id)) list.push({ t: now.name, id })
  keep(key, renameTag(list, key, id, name))
}
export const mergeSaved = (key: string, from: string, into: string) =>
  keep(key, mergeTag(tagsFor(key), key, from, into))
