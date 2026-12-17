import { Effect } from 'effect';

/**
 * A builder `house/no-service-constructor-imports` lets a module import, made with the constructor of `Effect` that
 * starts its function at once: it takes the folder, which the module that knows it passes.
 */
export const makeProjectReader = Effect.fnUntracedEager(function* (root: string) {
  const projects = yield* Effect.succeed([root]);

  return {
    projects,
  };
});
