import { enableCompileCache } from 'node:module';

/**
 * The work the startup test measures next to the hook (`runReferenceCpuIn` of `tests/helpers/bundled-bin.ts`): what
 * most of a warm hook does, loading Effect's core from its compile cache, with no code of the kit. It takes about 70 ms
 * of CPU time on an idle machine, Node's start included, and inflates on a slower or loaded machine as loading modules
 * does, which sorting and hashing rows did not (#1903). The module graph is Effect's, so a change of the kit cannot
 * move it.
 */
enableCompileCache();

await import('effect/Effect');
