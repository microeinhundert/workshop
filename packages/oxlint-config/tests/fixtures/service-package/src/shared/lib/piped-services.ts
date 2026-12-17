import { Effect, pipe } from 'effect';
import { gen } from 'effect/Effect';

/**
 * A service constructor `house/no-service-constructor-imports` finds behind the `pipe` method of the Effect it builds.
 */
export const makeTracedService = Effect.gen(function* () {
  const issues = yield* Effect.succeed(['first issue']);

  return {
    issues,
  };
}).pipe(Effect.withSpan('makeTracedService'));

/**
 * A service constructor the rule finds as the subject of a `pipe` call.
 */
export const makeAnnotatedService = pipe(
  Effect.gen(function* () {
    const issues = yield* Effect.succeed(['first issue']);

    return {
      issues,
    };
  }),
  Effect.withSpan('makeAnnotatedService'),
);

/**
 * A service constructor the rule finds built with a constructor of `Effect` imported by name.
 */
export const makeNamedService = gen(function* () {
  const issues = yield* Effect.succeed(['first issue']);

  return {
    issues,
  };
});

/**
 * A pure factory the rule lets a module import, though it calls a `pipe` of its own.
 */
export const makeLabels = pipe(['first issue'], (labels) => {
  return labels;
});
