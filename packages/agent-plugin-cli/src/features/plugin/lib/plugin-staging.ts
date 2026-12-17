import { Array, Effect, FileSystem, Function, Option, Path, pipe, type PlatformError, Result, String } from 'effect';

import { readPlugin } from '#src/features/plugin/lib/plugin-reading.ts';
import { requirePlatform } from '#src/features/plugin/model/platform-detection.ts';
import type { Platform, PlatformId } from '#src/features/plugin/model/platform.ts';
import { packagedSnapshot } from '#src/features/plugin/model/plugin-check.ts';
import type { FileEntry, PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { requireStagedFiles } from '#src/features/plugin/model/staging-rules.ts';
import { failedWith, validationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * Refuses a staging folder that is a symbolic link: a failed run would remove the link and leave its copies behind at
 * the destination.
 */
const refuseLinkedTarget = Effect.fnUntraced(function* (target: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const link = yield* fileSystem.lstat(target).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)));

  const isLink = Option.exists(link, (information) => {
    return information.type === 'SymbolicLink';
  });

  if (isLink) {
    return yield* validationFailed(`The staging directory must not be a symbolic link: ${target}`);
  }

  return yield* Effect.void;
});

/**
 * Refuses a staging folder that holds files.
 */
const refuseFilledTarget = Effect.fnUntraced(function* (target: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const exists = yield* fileSystem.exists(target);
  const entries = exists ? yield* fileSystem.readDirectory(target) : [];

  if (Array.isReadonlyArrayNonEmpty(entries)) {
    return yield* validationFailed(`The staging directory must be empty: ${target}`);
  }

  return yield* Effect.void;
});

/**
 * The real path of a path that may not exist yet: the real path of its nearest existing ancestor, followed by the names
 * below it. A symbolic link on the way to the staging folder then cannot hide that it lies inside the plugin.
 */
const realPathOf = Effect.fnUntraced(function* (target: string): Effect.fn.Return<string, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const parent = path.dirname(target);

  return yield* fileSystem.realPath(target).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.map(realPathOf(parent), (real) => {
        return path.join(real, path.basename(target));
      });
    }),
  );
});

/**
 * Requires a staging folder that is empty or absent, outside the plugin: a release overlays the previous one, so a file
 * left behind from an earlier staging would ship.
 */
const checkFreshTarget = Effect.fnUntraced(function* (root: string, target: string) {
  const path = yield* Path.Path;
  const realRoot = yield* realPathOf(root);
  const realTarget = yield* realPathOf(target);
  const inside = path.relative(realRoot, realTarget);

  if (!pipe(inside, String.startsWith('..')) && !path.isAbsolute(inside)) {
    return yield* validationFailed(`The staging directory must be outside the plugin: ${target}`);
  }

  yield* refuseLinkedTarget(target);

  yield* refuseFilledTarget(target);

  return yield* Effect.void;
});

/**
 * Writes one package file to the same relative path below the staging folder. Its bytes were read, never cloned by the
 * operating system, so no extended attributes follow the file (macOS `tar` stores them as `._*` entries).
 */
const stageFile = Effect.fnUntraced(function* (target: string, file: FileEntry) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.dirname(path.join(target, file.path)), {
    recursive: true,
  });

  yield* fileSystem.writeFile(path.join(target, file.path), file.bytes);
});

/**
 * Removes the folder a failed staging began, logging a failed removal and carrying on.
 */
const removeStaged = Effect.fnUntraced(function* (target: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem
    .remove(target, {
      force: true,
      recursive: true,
    })
    .pipe(
      Effect.tapError((error) => {
        return Effect.logWarning('plugin_staging_cleanup_failed').pipe(
          Effect.annotateLogs({
            failure: error.reason._tag,
          }),
        );
      }),
      Effect.ignore,
    );
});

/**
 * Copies the files in order. When one fails, everything written is removed, the folder included: it was empty or absent
 * when the staging began, so the next run finds it fresh.
 */
const stageFiles = (target: string, files: readonly FileEntry[]) => {
  return Effect.forEach(
    files,
    (file) => {
      return stageFile(target, file);
    },
    {
      concurrency: 1,
      discard: true,
    },
  ).pipe(
    Effect.onError(() => {
      return removeStaged(target);
    }),
  );
};

/**
 * How a plugin is staged: the platforms it may be for, and the one the command's flag names, if any.
 */
export interface StageOptions {
  readonly platform: Option.Option<PlatformId>;
  readonly platforms: readonly Platform[];
}

/**
 * The files of a plugin folder its platform packages: the platform the options name, or the one the folder's manifest
 * marks.
 */
const requirePackagedFiles = (snapshot: PluginSnapshot, options: StageOptions) => {
  return pipe(
    requirePlatform(snapshot, options.platforms, options.platform),
    Result.mapError((diagnostic) => {
      return validationFailed(`Could not stage plugin: ${diagnostic.message}`);
    }),
    Result.flatMap((platform) => {
      return requireStagedFiles(packagedSnapshot(platform, snapshot));
    }),
  );
};

/**
 * Stages the plugin deliverable: the entries its platform packages (for ChatGPT the manifests, `skills/` and
 * `assets/`; for Claude Code the whole folder), minus file metadata (`._*`, `.DS_Store`, `__MACOSX`) and installed
 * dependencies, into a new folder, and returns the plugin-relative paths it copied, in order. A release is made from
 * this folder, so what ships is this list and nothing else the plugin folder happens to hold. A symbolic link anywhere
 * in it is refused rather than followed. When staging fails after copying has started, the folder, which this run
 * found empty or created, is removed again so that the next run finds it fresh.
 */
export const stagePlugin = Effect.fn('stagePlugin')(
  function* (directory: string, out: string, options: StageOptions) {
    const path = yield* Path.Path;
    const root = path.resolve(directory);
    const target = path.resolve(out);
    yield* checkFreshTarget(root, target);
    const snapshot = yield* readPlugin(root);
    const files = yield* Effect.fromResult(requirePackagedFiles(snapshot, options));
    yield* stageFiles(target, files);

    return Array.map(files, (file) => {
      return file.path;
    });
  },
  Effect.catchTag('PlatformError', failedWith('Could not stage plugin')),
);
