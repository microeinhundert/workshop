import { Array, Effect, FileSystem, Match, Path, pipe, String } from 'effect';

import { directoryFiles } from '#src/shared/api/directory-files.ts';
import { failedWith, validationFailed } from '#src/shared/model/validation-failed.ts';

/**
 * The manifests of the plugin deliverable, relative to the plugin root. Everything else in the plugin folder
 * (`package.json`, `turbo.json`, caches) is workspace tooling and no part of a release.
 */
const MANIFESTS: readonly string[] = ['plugin.json', '.codex-plugin/plugin.json', '.app.json'];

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
 * Requires a staging folder that is empty or absent, outside the plugin: a release overlays the previous one, so a file
 * left behind from an earlier staging would ship.
 */
const requireFreshTarget = Effect.fnUntraced(function* (root: string, target: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const inside = path.relative(root, target);

  if (!pipe(inside, String.startsWith('..')) && !path.isAbsolute(inside)) {
    return yield* validationFailed(`The staging directory must be outside the plugin: ${target}`);
  }

  const exists = yield* fileSystem.exists(target);
  const entries = exists ? yield* fileSystem.readDirectory(target) : [];

  if (Array.isReadonlyArrayNonEmpty(entries)) {
    return yield* validationFailed(`The staging directory must be empty: ${target}`);
  }

  return yield* Effect.void;
});

/**
 * Refuses a symbolic link, which the staging would read through.
 */
const refuseSymbolicLink = Effect.fnUntraced(function* (file: string, relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const information = yield* fileSystem.lstat(file);

  return yield* Match.value(information.type).pipe(
    Match.when('SymbolicLink', () => {
      return validationFailed(`The plugin must not contain symbolic links: ${relative}`);
    }),
    Match.orElse(() => {
      return Effect.void;
    }),
  );
});

/**
 * Copies one deliverable file to the same relative path below the staging folder. The bytes are read and written, never
 * cloned by the operating system, so no extended attributes follow the file (macOS `tar` stores them as `._*` entries).
 * A symbolic link is refused: reading through it would ship a file from outside the plugin.
 */
const stageFile = Effect.fnUntraced(function* (root: string, target: string, relative: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* refuseSymbolicLink(path.join(root, relative), relative);

  const bytes = yield* fileSystem.readFile(path.join(root, relative));

  yield* fileSystem.makeDirectory(path.dirname(path.join(target, relative)), {
    recursive: true,
  });

  yield* fileSystem.writeFile(path.join(target, relative), bytes);
});

/**
 * Copies the files in order. When one fails, everything written is removed, the folder included: it was empty or absent
 * when the staging began, so the next run finds it fresh.
 */
const stageFiles = Effect.fnUntraced(function* (root: string, target: string, relatives: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* Effect.forEach(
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
      return Effect.ignore(
        fileSystem.remove(target, {
          force: true,
          recursive: true,
        }),
      );
    }),
  );
});

/**
 * Stages the plugin deliverable: `plugin.json`, `.codex-plugin/plugin.json`, `.app.json` and every file below `skills/`,
 * minus file metadata (`._*`, `.DS_Store`, `__MACOSX`), into a new folder, and returns the plugin-relative paths it
 * copied, in order. The release archives and the update uploaded with `update_plugin` are made from this folder, so
 * what ships is this list and nothing the plugin folder happens to hold. When staging fails after copying has started,
 * the folder, which this run found empty or created, is removed again so that the next run finds it fresh.
 */
export const stagePlugin = Effect.fn('stagePlugin')(
  function* (directory: string, out: string) {
    const path = yield* Path.Path;
    const root = path.resolve(directory);
    const target = path.resolve(out);
    yield* requireFreshTarget(root, target);
    const skillFiles = yield* directoryFiles(path.join(root, SKILLS));

    const skills = Array.map(skillFiles, (file) => {
      return path.relative(root, file);
    });

    const relatives = Array.filter([...MANIFESTS, ...skills], (relative) => {
      return !isMetadata(relative, path.sep);
    });

    yield* stageFiles(root, target, relatives);

    return relatives;
  },
  Effect.catchTag('PlatformError', failedWith('Could not stage plugin')),
);
