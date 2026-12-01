import { Effect, Exit, type Layer, Scope } from 'effect';

/**
 * Runs a Vitest global setup (`globalSetup` in `vite.config.ts`) written as one scoped effect, with the services of
 * `services`, and gives Vitest the teardown it awaits once the run ends: closing the setup's scope, which releases what
 * the setup acquired in it (`Effect.acquireRelease`, `makeTempDirectoryScoped`). A setup that fails releases what it
 * acquired before the failure at once, and Vitest stops the run on the rejection.
 *
 * This is the one shape of a global setup file: `export const setup = (project: TestProject) => runGlobalSetup(<Effect.gen
 * of the setup>, <layer>)`. The setup and its release are written together in `Effect.gen`, so no step chains through
 * `Effect.flatMap` (`studio/no-pipe-flat-map`), and the teardown is no closure over `Effect.runPromise` returned from
 * inside an Effect (Effect's `runEffectInsideEffect`).
 */
export const runGlobalSetup = <Failure, Services>(setup: Effect.Effect<unknown, Failure, Scope.Scope | Services>, services: Layer.Layer<Services>) => {
  const opened = Scope.make().pipe(
    Effect.tap((scope) => {
      return setup.pipe(
        Scope.provide(scope),
        Effect.onError((cause) => {
          return Scope.close(scope, Exit.failCause(cause));
        }),
      );
    }),
    Effect.map((scope) => {
      return () => {
        return Effect.runPromise(Scope.close(scope, Exit.void));
      };
    }),
  );

  return Effect.runPromise(opened.pipe(Effect.provide(services)));
};
