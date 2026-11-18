import { Effect, Schema } from 'effect';
import { build, type BuildOptions, type BuildResult } from 'esbuild';

/**
 * Esbuild rejected a build; `cause` carries its diagnostics.
 */
export class EsbuildError extends Schema.TaggedError<EsbuildError, { readonly brand: unique symbol }>()('EsbuildError', { cause: Schema.Defect() }) {}

/**
 * Runs one esbuild build as an Effect that fails with a typed {@link EsbuildError}.
 * Each run starts its own build, and the result type follows the options as in esbuild's own signature.
 */
export const esbuild = <Options extends BuildOptions>(options: Options & Readonly<Record<Exclude<keyof Options, keyof BuildOptions>, never>>) => {
  return Effect.tryPromise({
    catch: (cause) => {
      return EsbuildError.make({ cause });
    },
    try: (): PromiseLike<BuildResult<Options>> => {
      return build(options);
    },
  });
};
