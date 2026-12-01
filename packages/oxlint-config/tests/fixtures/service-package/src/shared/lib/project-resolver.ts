import { Effect } from 'effect';

/**
 * A builder `studio/no-service-constructor-imports` lets a module import: it builds a service from a value known only
 * at run time, which the module that loads that value passes it.
 */
export const makeProjectResolver = Effect.fn('makeProjectResolver')(function* (root: string) {
  const projects = yield* Effect.succeed([root]);

  return {
    projects,
  };
});
