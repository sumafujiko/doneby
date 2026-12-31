// Just enough types for Node's built-in test runner, so the tests typecheck without adding @types/node.
declare module 'node:test' {
  export interface TestContext {
    /** a line in the report that is no failure */
    diagnostic(message: string): void
  }
  export function test(name: string, fn: (t: TestContext) => void | Promise<void>): void
  export function beforeEach(fn: () => void | Promise<void>): void
  export const mock: {
    timers: { enable(o: { apis: string[]; now?: number }): void; setTime(t: number): void }
  }
  export function after(fn: () => void | Promise<void>): void
}
declare module 'node:assert/strict' {
  const assert: {
    ok(value: unknown, message?: string): void
    equal(actual: unknown, expected: unknown, message?: string): void
    deepEqual(actual: unknown, expected: unknown, message?: string): void
    notEqual(actual: unknown, expected: unknown, message?: string): void
    rejects(p: Promise<unknown>, message?: string): Promise<void>
    match(value: string, regExp: RegExp, message?: string): void
    doesNotMatch(value: string, regExp: RegExp, message?: string): void
  }
  export default assert
}
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string
  export function readdirSync(path: string, options: { recursive: true }): string[]
  export function writeFileSync(path: string, data: string, encoding: 'utf8'): void
}
declare module 'node:path' {
  export function dirname(path: string): string
  export function resolve(...parts: string[]): string
}
declare module 'node:url' {
  export function fileURLToPath(url: string): string
}
declare const process: { argv: string[] }
