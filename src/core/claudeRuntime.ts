// Types for the Claude artifact runtime capabilities (claude.use(...)). Only present when doneby runs as a Claude
// artifact; everywhere else they stay null. Types only: describes just the parts the app calls.

/** A document snapshot from the artifact's synced db. */
export interface DbSnapshot {
  exists: boolean
  metadata: { fromCache: boolean }
  data(): unknown
}

/** One document in the synced db, e.g. days/2026-12-31 or settings/main. */
export interface DbDoc {
  set(v: unknown): Promise<unknown>
  onSnapshot(next: (s: DbSnapshot) => void, error?: () => void): unknown
}

/** claude.use('db'): the artifact's synced document store. */
export interface ClaudeDb {
  doc(path: string): DbDoc
  collection(path: string): { get(): Promise<{ docs: DbSnapshot[] }> }
}

/** claude.use('downloads'): saving a file from inside the artifact. */
export interface ClaudeDownloads {
  save(file: { filename: string; data: string }): Promise<unknown>
}

/** claude.use('sample'): a model call (used to tidy dictated notes). */
export type ClaudeSample = (
  prompt: string,
  opts: { modelTier: string; onText?: (e: { text: string }) => void },
) => Promise<{ text: string }>

/** claude.use('dictation'): speech to text for the day's notes. */
export interface ClaudeDictation {
  start(): Promise<unknown>
  stop(): Promise<unknown>
  onState(fn: (e: { state: string }) => void): void
  onPartial(fn: (e: { text: string }) => void): void
  onFinal(fn: (e: { text: string }) => void): void
}
