// Lets a test load app modules that import each other without file extensions. Import it before them.
const nodeMod: string = 'node:module'
const { registerHooks } = await import(nodeMod)
registerHooks({
  resolve(specifier: string, context: unknown, next: (s: string, c: unknown) => unknown) {
    try {
      return next(specifier, context)
    } catch (err) {
      if (specifier.startsWith('.') && !specifier.endsWith('.ts')) return next(specifier + '.ts', context)
      throw err
    }
  },
})
export {}
