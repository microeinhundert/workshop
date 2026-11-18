import { Data, Effect } from 'effect';

/**
 * Esbuild rejected a build; `cause` carries its diagnostics.
 */
export class EsbuildError extends Data.TaggedError('EsbuildError')<{
  readonly cause: unknown;
}> {}

/**
 * Lifts one call of esbuild's Promise API into an Effect that fails with a typed {@link EsbuildError}.
 * The call stays a thunk so each run starts its own build and keeps esbuild's option-dependent result type.
 */
export const esbuild = <Output>(run: () => Promise<Output>) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return new EsbuildError({ cause });
    },
    try: async () => {
      return await run();
    },
  });
};
