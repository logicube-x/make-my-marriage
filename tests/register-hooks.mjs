import { registerHooks } from 'node:module';

// Resolve the same TypeScript aliases as the app under Node's built-in test runner.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/')) {
      return next(new URL('../src/' + specifier.slice(2) + '.ts', import.meta.url).href, context);
    }
    if (specifier === 'next/headers') return next('next/headers.js', context);
    return next(specifier, context);
  },
});
