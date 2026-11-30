import { Effect } from 'effect';

/**
 * A service constructor `studio/no-service-constructor-imports` finds when a module imports it: an Effect that builds
 * a service from the context.
 */
export const makeIssueService = Effect.gen(function* () {
  const issues = yield* Effect.succeed(['first issue']);

  return {
    issues,
  };
});
