// Just enough types for Node's built-in test runner, so the tests typecheck without adding @types/node.
declare module 'node:test' {
  export function test(name: string, fn: () => void | Promise<void>): void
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
}
