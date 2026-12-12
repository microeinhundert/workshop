import { Effect, Exit, Layer, Scope } from 'effect';

/**
 * Runs a Vitest global setup (`globalSetup` in `tooling/test/test-settings.ts`) written as one scoped effect, with the
 * services of `services`, and gives Vitest the teardown it awaits once the run ends: closing the setup's scope, which
 * releases what the setup acquired in it (`Effect.acquireRelease`, `makeTempDirectoryScoped`), then the resources of
 * the layer, which is built into the same scope. A setup that fails releases what it acquired before the failure at
 * once, and Vitest stops the run on the rejection.
 *
 * This is the one shape of this package's global setup files: `export const setup = (project: TestProject) =>
 * runGlobalSetup(<Effect.gen of the setup>, <layer>)`. The setup and its release are written together in `Effect.gen`,
 * so no step chains through `Effect.flatMap` (`house/no-pipe-flat-map`), and the teardown is no closure over
 * `Effect.runPromise` returned from inside an Effect (Effect's `runEffectInsideEffect`).
 */
export const runGlobalSetup = <Failure, LayerFailure, Services>(setup: Effect.Effect<unknown, Failure, Scope.Scope | Services>, services: Layer.Layer<Services, LayerFailure>) => {
  /**
   * Builds the layer into the setup's scope, so its resources live until the teardown and are released after the
   * setup's own finalizers, and runs the setup with its services in that scope.
   */
  const started = Effect.fnUntraced(function* (scope: Scope.Closeable) {
    const context = yield* Layer.buildWithScope(services, scope);

    return yield* setup.pipe(Scope.provide(scope), Effect.provideContext(context));
  });

  const opened = Scope.make().pipe(
    Effect.tap((scope) => {
      return started(scope).pipe(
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

  return Effect.runPromise(opened);
};
