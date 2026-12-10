import { Cause, Effect } from 'effect';

/**
 * Loads a module of the bundled bin on demand, through a dynamic `import(…)` that `vp pack` writes into a chunk of its
 * own, so a hook call that never needs the module never loads it. A chunk that cannot load means a broken install: a
 * defect. Where a Policy loads it (a built-in's rule), the Policy's fail mode answers it like every other failure of
 * the Policy: `closed` denies the call, naming the load failure, and `open` allows it and logs `policy_failed_open`.
 * Where a session-start check loads it inside `checkWithin` (the checks of `worktree-health` and `workspace-links`),
 * the defect becomes the check's reason and the agent reads it as context, never reaching the fail mode. Where the
 * failure report loads its writer (`withFailureReport`), the defect makes it write the message unformatted with the
 * load failure, and the hook blocks all the same. Anywhere else (the command line, an adapter) the defect ends the
 * hook, which blocks.
 */
export const loadChunk = <Module>(load: () => Promise<Module>) => {
  return Effect.tryPromise({
    catch: Cause.die,
    try: load,
  }).pipe(Effect.catch(Effect.failCause));
};
