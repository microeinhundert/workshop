import { causeProblem } from '@microeinhundert/effect-kit';
import { decodeManifest, packageRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Function, Match, Option, Path, Schema } from 'effect';

import type { ConfigUnloadable } from '#src/features/config/model/config-failures.ts';
import type { ConfigFile } from '#src/features/config/model/config-file.ts';
import { commonJsConfig, invalidConfig, outdatedImportConfig, swappedBundleConfig, unloadableBy, unloadableConfig } from '#src/features/config/model/config-refusals.ts';
import { isModuleSyntaxRefusal, isSwappedBundle, missingExport } from '#src/features/config/model/failed-import.ts';
import type { KitTool } from '#src/features/config/model/kit-tool.ts';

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
 * The value a JSON configuration file holds.
 */
const jsonValue = Effect.fn('jsonValue')(function* (tool: KitTool, file: ConfigFile) {
  const fileSystem = yield* FileSystem.FileSystem;

  const text = yield* fileSystem.readFileString(file.path).pipe(
    Effect.mapError((error) => {
      return unloadableConfig(tool, file, error.message);
    }),
  );

  return yield* parseJson(text).pipe(
    Effect.mapError((error) => {
      return unloadableConfig(tool, file, `it is not JSON (${error.message})`);
    }),
  );
});

/**
 * The failure for a configuration module whose import failed with the cause: an import a module lacks or a bundle
 * swapped under the load name a build as the cause, any other cause is the problem itself.
 */
const loadFailure = (tool: KitTool, file: ConfigFile, cause: unknown) => {
  return Option.match(missingExport(cause), {
    onNone: () => {
      if (isSwappedBundle(cause)) {
        return swappedBundleConfig(tool, file, causeProblem(cause));
      }

      return unloadableConfig(tool, file, causeProblem(cause));
    },
    onSome: (refused) => {
      return outdatedImportConfig(tool, file, refused);
    },
  });
};

/**
 * The nearest `package.json` at or above a file, where its type is `commonjs`. None too where it
 * cannot be read or decoded, since it only adds to the report of a load that has failed already.
 */
const commonJsManifest = Effect.fn('commonJsManifest')(
  function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* packageRoot(path.dirname(file));
    const manifest = path.join(root, 'package.json');
    const text = yield* fileSystem.readFileString(manifest);
    const { type } = yield* decodeManifest(text);

    return Option.liftPredicate(manifest, () => {
      return type === 'commonjs';
    });
  },
  Effect.orElseSucceed(() => {
    return Option.none<string>();
  }),
);

/**
 * The failure of a load, whose fix names the `package.json` to change where its type made
 * Node read a TypeScript file as CommonJS; a `.mjs` file is a module whatever that type is.
 */
const typedLoadFailure = Effect.fn('typedLoadFailure')(function* (tool: KitTool, file: ConfigFile, failure: ConfigUnloadable) {
  const path = yield* Path.Path;

  if (path.extname(file.path) !== '.ts' || !isModuleSyntaxRefusal(failure.cause)) {
    return failure;
  }

  const found = yield* commonJsManifest(file.path);

  return Option.match(found, {
    onNone: Function.constant(failure),
    onSome: (manifest) => {
      return commonJsConfig(tool, manifest, failure);
    },
  });
});

/**
 * The default export of a configuration module, which Node loads, stripping the types of a TypeScript one.
 */
const moduleValue = Effect.fn('moduleValue')(function* (tool: KitTool, file: ConfigFile) {
  const path = yield* Path.Path;

  const url = yield* path.toFileUrl(file.path).pipe(
    Effect.mapError((error) => {
      return unloadableConfig(tool, file, error.message);
    }),
  );

  const loaded = yield* Effect.tryPromise({
    catch: (cause) => {
      return unloadableBy(cause, loadFailure(tool, file, cause));
    },
    try: () => {
      return import(url.href);
    },
  }).pipe(
    Effect.catchTag('ConfigUnloadable', (failure) => {
      return Effect.flip(typedLoadFailure(tool, file, failure));
    }),
    Effect.andThen(decodeConfigModule),
    Effect.catchTag('SchemaError', () => {
      return Effect.fail(unloadableConfig(tool, file, 'it has no default export'));
    }),
  );

  return loaded.default;
});

/**
 * The tool's configuration a file holds: the JSON of a `.json` file, the default export of any other, which Node
 * imports as a module (a `.ts` one through type stripping), decoded by the tool's configuration Schema; a value it
 * refuses makes the file an invalid configuration, and so does a key the Schema does not name, so a misspelt key fails
 * instead of being ignored. Its decoder is built once, when the tool calls this at module scope.
 */
export const configModule = <Config>(tool: KitTool, schema: Schema.Decoder<Config>) => {
  const decode = Schema.decodeUnknownEffect(schema, {
    onExcessProperty: 'error',
  });

  return Effect.fn('configModule')(function* (file: ConfigFile) {
    const path = yield* Path.Path;

    const value = yield* Match.value(path.extname(file.path)).pipe(
      Match.when('.json', () => {
        return jsonValue(tool, file);
      }),
      Match.orElse(() => {
        return moduleValue(tool, file);
      }),
    );

    return yield* decode(value).pipe(
      Effect.mapError((error) => {
        return invalidConfig(tool, file, `it does not decode as a ${tool.configNoun} (${error.message})`);
      }),
    );
  });
};
