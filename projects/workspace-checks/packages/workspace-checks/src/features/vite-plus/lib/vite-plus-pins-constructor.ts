// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { decodeManifest } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Function, Option, Path, Schema } from 'effect';

import type { CheckContext, Finding } from '#src/features/check/model/check.ts';
import { checkConstructor } from '#src/features/config/model/check-constructor.ts';
import { decodeVitePlus, type FolderManifest, mismatchFinding, vitePlusPinMismatches } from '#src/features/vite-plus/lib/vite-plus-pins.ts';
import { declaredFile } from '#src/shared/lib/declared-file.ts';

/**
 * The options of `vite-plus-pins`: where the installed vite-plus's manifest sits, relative to the repository root, or
 * to the folder of the configuration file that writes the entry when it starts with `./` or `../`.
 */
const VitePlusPinsOptionsSchema = Schema.Struct({
  vitePlus: Schema.NonEmptyString.annotate({
    description: "The path of the installed vite-plus's `package.json`, whose `vite` and `vitest` dependencies are the pins, relative to the repository root, or to the folder of the configuration file that writes the entry when it starts with `./` or `../`.",
    examples: ['node_modules/vite-plus/package.json'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('node_modules/vite-plus/package.json'))),
});

/**
 * The manifests the check reads: the root's, read from its `package.json`, and
 * every workspace's, each with its folder relative to the root (`.` for the root).
 */
const contextManifests = Effect.fnUntraced(function* (context: CheckContext) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const rootText = yield* fileSystem.readFileString(path.join(context.root, 'package.json'));
  const rootManifest = yield* decodeManifest(rootText);

  const manifests: readonly FolderManifest[] = [
    {
      folder: '.',
      manifest: rootManifest,
    },
    ...Array.map(context.workspaces, ({ folder, manifest }) => {
      return {
        folder,
        manifest,
      };
    }),
  ];

  return manifests;
});

/**
 * The finding of a repository whose vite-plus manifest is not there: the dependencies are not installed, as in a fresh
 * clone or a worktree, and the fix names the install with the root it runs for.
 */
const notInstalledFinding = (file: string, root: string): Finding => {
  return {
    fix: `Install the repository's dependencies: \`npm ci --prefix ${root}\`.`,
    message: `${file} is not there, so the pins of the installed vite-plus cannot be read: the dependencies are not installed.`,
    subject: file,
  };
};

/**
 * The `vite-plus-pins` constructor: its Check reports every manifest whose `vite` alias,
 * `vitest` override or `@vitest/coverage-v8` differs from what the installed vite-plus
 * pins, and a root without the `vite` and `vitest` overrides, each naming the spec to set.
 * Where the vite-plus manifest is missing it reports that alone, with the install to run.
 */
export const VITE_PLUS_PINS_CONSTRUCTOR = checkConstructor({
  make: (options, entry) => {
    return {
      id: entry.id,
      run: Effect.fnUntraced(function* (context) {
        const fileSystem = yield* FileSystem.FileSystem;

        const vitePlusFile = yield* declaredFile(
          {
            configFolder: entry.configFolder,
            root: context.root,
          },
          options.vitePlus,
        );

        const vitePlusText = yield* fileSystem.readFileString(vitePlusFile.absolute).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

        if (Option.isNone(vitePlusText)) {
          return [notInstalledFinding(vitePlusFile.relative, context.root)];
        }

        const vitePlus = yield* decodeVitePlus(vitePlusText.value);
        const manifests = yield* contextManifests(context);

        return Array.map(vitePlusPinMismatches(vitePlus.dependencies, manifests), mismatchFinding);
      }),
    };
  },
  name: 'vite-plus-pins',
  options: VitePlusPinsOptionsSchema,
});
