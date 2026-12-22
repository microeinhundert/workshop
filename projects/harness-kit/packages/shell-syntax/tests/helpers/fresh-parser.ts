import { vi } from '@effect/vitest';
import { Effect } from 'effect';

/**
 * The parser as a process holds it that has parsed nothing: its patterns not compiled, its Schemas not built. Each run
 * drops every module the worker holds and imports the parser's anew. A test file that runs later in the worker imports
 * its modules anew too, which costs it the import and nothing else: no module of the parser registers anything as it
 * loads.
 */
export const freshParser = Effect.promise(() => {
  vi.resetModules();

  return Promise.all([import('#src/features/parser/model/parse.ts'), import('#src/features/syntax/model/thrown-error.ts')]);
});
