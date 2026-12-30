// Pure skill-version inspection for pasted AI plan cards (zero DOM).
import { SKILL_VERSION } from './skillMeta'

export interface SkillVersionStatus {
  found: string | null
  current: string
  outdated: boolean
}

/** Extract `skillVersion` from pasted JSON/AI reply text and compare against the current built skill version. */
export function inspectSkillVersion(rawText: string, current = SKILL_VERSION): SkillVersionStatus {
  if (!rawText) return { found: null, current, outdated: false }
  let found: string | null = null
  const m = rawText.match(/["“”]skillVersion["“”]\s*:\s*["“”]([^"“”\r\n]+)["“”]/)
  if (m && m[1]) {
    found = m[1].trim()
  } else {
    try {
      const parsed = JSON.parse(rawText) as { skillVersion?: unknown }
      if (typeof parsed?.skillVersion === 'string' && parsed.skillVersion.trim()) {
        found = parsed.skillVersion.trim()
      }
    } catch {
      /* partial or wrapped text */
    }
  }
  return {
    found,
    current,
    outdated: !!found && found !== current,
  }
}
