import type { FileTree } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Schema } from 'effect';

import { type AppFacts, AppManifest } from '#src/shared/api/app-manifest.ts';
import { ManifestBroken } from '#src/shared/model/manifest-failures.ts';

/**
 * What the `Info.plist` of a stand-in holds: JSON, which any machine
 * reads, where that of a real app has a form only a Mac does.
 */
const ManifestText = Schema.fromJsonString(
  Schema.Struct({
    identifier: Schema.OptionFromOptionalKey(Schema.String),
    minimumSystem: Schema.OptionFromOptionalKey(Schema.String),
    version: Schema.OptionFromOptionalKey(Schema.String),
  }),
);

/**
 * Reads what a stand-in says of itself.
 */
const decodeManifest = Schema.decodeEffect(ManifestText);

/**
 * Writes what a stand-in says of itself.
 */
const encodeManifest = Schema.encodeEffect(ManifestText);

/**
 * The file in which a stand-in for an app of macOS says these things of itself, by the name of the app's folder.
 */
export const manifestFile = Effect.fnUntraced(function* (bundle: string, facts: AppFacts) {
  const files: FileTree = {
    [`${bundle}/Contents/Info.plist`]: yield* encodeManifest(facts),
  };

  return files;
});

/**
 * A machine that reads what each stand-in says of itself in its {@link manifestFile}.
 */
export const bundledManifest = Effect.map(FileSystem.FileSystem, (fileSystem) => {
  return AppManifest.of({
    read: Effect.fnUntraced(
      function* (app) {
        const text = yield* fileSystem.readFileString(`${app}/Contents/Info.plist`);

        return yield* decodeManifest(text);
      },
      Effect.mapError((cause) => {
        return ManifestBroken.make({
          cause,
          message: 'the stand-in says nothing of itself',
        });
      }),
    ),
  });
});
