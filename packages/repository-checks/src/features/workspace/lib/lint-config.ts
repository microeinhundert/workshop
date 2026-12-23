import { thrownText } from '@microeinhundert/effect-kit';
import { Effect, Path, Predicate, Schema } from 'effect';

import { LintConfigUnloadable } from '#src/features/workspace/lib/lint-config-failures.ts';

/**
 * What a configuration given as a function is called with: a production build, as `vp build` calls it. No package's
 * lint half depends on it.
 */
const BUILD_ENVIRONMENT = {
  command: 'build',
  mode: 'production',
};

/**
 * Whether a configuration is given as a function of the run (`defineConfig(({ command }) => …)`), which returns it or
 * a promise of it.
 */
const isConfigFunction = (value: unknown): value is (environment: typeof BUILD_ENVIRONMENT) => object => {
  return Predicate.isFunction(value);
};

/**
 * Reads the default export of a loaded configuration module.
 */
const decodeModule = Schema.decodeUnknownEffect(
  Schema.Struct({
    default: Schema.Unknown,
  }),
);

/**
 * Whether a value is a lint override with its file patterns.
 */
const isLintOverride = Schema.is(
  Schema.Struct({
    files: Schema.Array(Schema.String),
  }),
);

/**
 * Reads the lint overrides of a Vite configuration, none where it has none. Each is declared, not decoded, so it stays
 * the object the configuration holds and one that two packages share is known for the same.
 */
const decodeConfig = Schema.decodeUnknownEffect(
  Schema.Struct({
    lint: Schema.Struct({
      overrides: Schema.declare(isLintOverride).pipe(Schema.Array, Schema.withDecodingDefaultKey(Effect.succeed([]))),
    }).pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  }),
);

/**
 * The failure of a configuration that could not be loaded, with what the load threw or failed with.
 */
const unloadable = (cause: unknown) => {
  return LintConfigUnloadable.make({
    cause,
    message: thrownText(cause),
  });
};

/**
 * The lint overrides of a package's `vite.config.ts`, given by its absolute path, as the configuration holds them once
 * it is evaluated: those of the shared preset, then the package's own. Node imports the module, stripping its types.
 */
export const lintOverrides = Effect.fn('lintOverrides')(function* (file: string) {
  const path = yield* Path.Path;
  const url = yield* Effect.mapError(path.toFileUrl(file), unloadable);

  const module = yield* Effect.tryPromise({
    catch: unloadable,
    try: () => {
      return import(url.href);
    },
  }).pipe(
    Effect.andThen(decodeModule),
    Effect.catchTag('SchemaError', (error) => {
      return Effect.fail(unloadable(error));
    }),
  );

  const config = yield* Effect.tryPromise({
    catch: unloadable,
    try: () => {
      return Promise.resolve(isConfigFunction(module.default) ? module.default(BUILD_ENVIRONMENT) : module.default);
    },
  });

  const { lint } = yield* Effect.mapError(decodeConfig(config), unloadable);

  return lint.overrides;
});
