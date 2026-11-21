import { Effect } from 'effect';

/**
 * Builds an operation whose dependencies are resolved on every call, so request-scoped ports such as the signed-in
 * user's repositories come from the calling request's context rather than from the service's construction.
 */
export const perCall = <Dependencies, Requirements, Args extends readonly unknown[], Success, Failure, OperationRequirements>(
  dependencies: Effect.Effect<Dependencies, never, Requirements>,
  build: (resolved: Dependencies) => (...args: Args) => Effect.Effect<Success, Failure, OperationRequirements>,
) => {
  return (...args: Args) => {
    return Effect.flatMap(dependencies, (resolved) => {
      return build(resolved)(...args);
    });
  };
};
