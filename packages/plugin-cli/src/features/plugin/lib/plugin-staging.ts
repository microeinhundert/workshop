import { Array, Effect, FileSystem, Function, Option, Path, pipe, type PlatformError, String } from 'effect';

import { directoryFiles } from '#src/shared/api/directory-files.ts';
import { failedWith, validationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * The manifest every plugin deliverable has, relative to the plugin root.
 */
const MANIFEST = 'plugin.json';

/**
 * The manifests a plugin deliverable may have, relative to the plugin root: each is staged when the plugin has it.
 * Everything else in the plugin folder (`package.json`, `turbo.json`, caches) is workspace tooling and no part of a
 * release.
 */
const OPTIONAL_MANIFESTS: readonly string[] = ['.codex-plugin/plugin.json', '.app.json', 'mcp.json'];

/**
 * The folder of the plugin deliverable that holds its skills, relative to the plugin root.
 */
const SKILLS = 'skills';

/**
 * The names of file metadata that no deliverable carries: macOS AppleDouble files (`._*`, which hold extended
 * attributes), Finder's `.DS_Store` and the `__MACOSX` folder that zip archives of macOS add.
 */
const METADATA: readonly string[] = ['.DS_Store', '__MACOSX'];

/**
 * Whether a plugin-relative path names file metadata, or lies in a folder that does.
 */
const isMetadata = (relative: string, separator: string): boolean => {
  return Array.some(String.split(relative, separator), (part) => {
    return pipe(part, String.startsWith('._')) || Array.contains(METADATA, part);
  });
};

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
 * Whether a plugin-relative file is reached through a symbolic link: the file is one, dangling or not, or its real path
 * is not its path below the real plugin root because a folder on its way is one.
 */
const isReachedThroughLink = Effect.fnUntraced(function* (root: string, relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const information = yield* fileSystem.lstat(path.join(root, relative));

  if (information.type !== 'SymbolicLink') {
    const real = yield* fileSystem.realPath(path.join(root, relative));
    const realRoot = yield* fileSystem.realPath(root);

    return real !== path.join(realRoot, relative);
  }

  return true;
});

/**
 * Refuses a file reached through a symbolic link, be it the file or a folder on its way: reading through it would ship
 * what lies outside the plugin.
 */
const refuseSymbolicLink = Effect.fnUntraced(function* (root: string, relative: string) {
  const isLink = yield* isReachedThroughLink(root, relative);

  if (isLink) {
    return yield* validationFailed(`The plugin must not contain symbolic links: ${relative}`);
  }

  return yield* Effect.void;
});

/**
 * Copies one deliverable file to the same relative path below the staging folder. The bytes are read and written, never
 * cloned by the operating system, so no extended attributes follow the file (macOS `tar` stores them as `._*` entries).
 * A symbolic link is refused: reading through it would ship a file from outside the plugin.
 */
const stageFile = Effect.fnUntraced(function* (root: string, target: string, relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* refuseSymbolicLink(root, relative);

  const bytes = yield* fileSystem.readFile(path.join(root, relative));

  yield* fileSystem.makeDirectory(path.dirname(path.join(target, relative)), {
    recursive: true,
  });

  yield* fileSystem.writeFile(path.join(target, relative), bytes);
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
const stageFiles = (root: string, target: string, relatives: readonly string[]) => {
  return Effect.forEach(
    relatives,
    (relative) => {
      return stageFile(root, target, relative);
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
 * The optional manifests the plugin has. A manifest reached through a symbolic link counts as present, so that staging
 * refuses it rather than leaving it out.
 */
const presentManifests = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.filter(
    OPTIONAL_MANIFESTS,
    (relative) => {
      return fileSystem.lstat(path.join(root, relative)).pipe(Effect.as(true), Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeed(false))));
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Stages the plugin deliverable: `plugin.json`, each of `.codex-plugin/plugin.json`, `.app.json` and `mcp.json` the
 * plugin has, and every file below `skills/`, minus file metadata (`._*`, `.DS_Store`, `__MACOSX`), into a new folder,
 * and returns the plugin-relative paths it copied, in order. A release is made from this folder, so what ships is this
 * list and nothing the plugin folder happens to hold. When staging fails after copying has started, the folder, which
 * this run found empty or created, is removed again so that the next run finds it fresh.
 */
export const stagePlugin = Effect.fn('stagePlugin')(
  function* (directory: string, out: string) {
    const path = yield* Path.Path;
    const root = path.resolve(directory);
    const target = path.resolve(out);
    yield* checkFreshTarget(root, target);
    const manifests = yield* presentManifests(root);
    const skillFiles = yield* directoryFiles(path.join(root, SKILLS));

    const skills = Array.map(skillFiles, (file) => {
      return path.relative(root, file);
    });

    const relatives = Array.filter([MANIFEST, ...manifests, ...skills], (relative) => {
      return !isMetadata(relative, path.sep);
    });

    yield* stageFiles(root, target, relatives);

    return relatives;
  },
  Effect.catchTag('PlatformError', failedWith('Could not stage plugin')),
);
