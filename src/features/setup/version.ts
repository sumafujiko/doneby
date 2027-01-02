// Pure skill-version inspection for pasted AI plan cards (zero DOM).
import { SKILL_VERSION } from './skillMeta'

export interface SkillVersionStatus {
  found: string | null
  current: string
  outdated: boolean
}

/** Extract `skillVersion` (JSON) or `skill: <version>` (plain-text plan card) and compare against current. */
export function inspectSkillVersion(rawText: string, current = SKILL_VERSION): SkillVersionStatus {
  if (!rawText) return { found: null, current, outdated: false }
  let found: string | null = null
  const jsonMatch = rawText.match(/["“”]skillVersion["“”]\s*:\s*["“”]([^"“”\r\n]+)["“”]/)
  const textMatch = rawText.match(
    /(?:^|\n)\s*(?:skill|skillVersion|done\/?by\s+planner)\s*[:v]\s*v?([0-9]+\.[a-z0-9._-]+)/i,
  )
  if (jsonMatch && jsonMatch[1]) {
    found = jsonMatch[1].trim()
  } else if (textMatch && textMatch[1]) {
    found = textMatch[1].trim()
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
