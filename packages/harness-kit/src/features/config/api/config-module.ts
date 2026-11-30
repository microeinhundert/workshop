import { Effect, FileSystem, Match, Path, Schema } from 'effect';

import { ConfigUnloadable } from '#src/features/config/model/config-failures.ts';
import { type ConfigFile, invalidConfig } from '#src/features/config/model/config-file.ts';
import { decodeHarnessConfig } from '#src/features/config/model/harness-config.ts';
import { causeProblem } from '#src/features/hook/model/cause-problem.ts';

/**
 * Parses JSON text into a value for the configuration's Schema to decode.
 */
const parseJson = Schema.decodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * Reads a loaded module's default export, for the configuration's Schema to decode; its other exports are ignored.
 */
const decodeConfigModule = Schema.decodeUnknownEffect(
  Schema.Struct({
    default: Schema.Unknown,
  }),
);

/**
 * The failure for a configuration file that could not be loaded, with the given problem.
 */
const unloadable = (file: ConfigFile, problem: string) => {
  return ConfigUnloadable.make({
    files: file.files,
    fix: `Make ${file.path} load (a JSON file holds one JSON object; a TypeScript file default-exports \`defineConfig({ … })\` and imports only what resolves from its folder), then run \`harness-kit config check\` until it passes.`,
    message: `The harness configuration ${file.path} could not be loaded: ${problem}.`,
  });
};

/**
 * The value a JSON configuration file holds.
 */
const jsonValue = Effect.fn('jsonValue')(function* (file: ConfigFile) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem.readFileString(file.path).pipe(
    Effect.mapError((error) => {
      return unloadable(file, error.message);
    }),
  );

  return yield* parseJson(text).pipe(
    Effect.mapError((error) => {
      return unloadable(file, `it is not JSON (${error.message})`);
    }),
  );
});

/**
 * The default export of a configuration module, which Node loads, stripping the types of a TypeScript one.
 */
const moduleValue = Effect.fn('moduleValue')(function* (file: ConfigFile) {
  const path = yield* Path.Path;

  const url = yield* path.toFileUrl(file.path).pipe(
    Effect.mapError((error) => {
      return unloadable(file, error.message);
    }),
  );

  const loaded = yield* Effect.tryPromise({
    catch: (cause) => {
      return unloadable(file, causeProblem(cause));
    },
    try: () => {
      return import(url.href);
    },
  }).pipe(
    Effect.andThen(decodeConfigModule),
    Effect.catchTag('SchemaError', () => {
      return Effect.fail(unloadable(file, 'it has no default export'));
    }),
  );

  return loaded.default;
});

/**
 * The configuration a file holds: the JSON of a `.json` file, the default export of any other, which Node imports as a
 * module (`harness.config.ts` through type stripping), decoded as a harness configuration.
 */
export const configModule = Effect.fn('configModule')(function* (file: ConfigFile) {
  const path = yield* Path.Path;

  const value = yield* Match.value(path.extname(file.path)).pipe(
    Match.when('.json', () => {
      return jsonValue(file);
    }),
    Match.orElse(() => {
      return moduleValue(file);
    }),
  );

  return yield* decodeHarnessConfig(value).pipe(
    Effect.mapError((error) => {
      return invalidConfig(file, `it does not decode as a harness configuration (${error.message})`);
    }),
  );
});
