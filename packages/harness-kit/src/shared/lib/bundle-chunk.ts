import { Cause, Effect } from 'effect';

/**
 * Loads a module of the bundled bin on demand, through a dynamic `import(…)` that `vp pack` writes into a chunk of its
 * own, so a hook call that never needs the module never loads it. A chunk that cannot load means a broken install: a
 * defect, which blocks like every other one.
 */
export const loadChunk = <Module>(load: () => Promise<Module>) => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: load,
  }).pipe(Effect.catch(Effect.failCause));
};
