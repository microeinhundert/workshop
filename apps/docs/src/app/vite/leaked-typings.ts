import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

/**
 * The folder React Router names a route's typings by.
 */
const TYPINGS_FOLDER = '+types';

/**
 * Removes the route typings React Router wrote into a project's own sources. A project builds with the shell's app,
 * which lies outside the project's folder, and React Router writes a route's typings below
 * `<project>/.react-router/types/<the app's path relative to the project>`: that relative path climbs out of
 * `.react-router/` and lands in the project's `src/app/`, where the typings import modules by a path that does not
 * resolve from there and nothing imports them. React Router offers no way to write them elsewhere, so a build ends by
 * removing them, and a project's `.gitignore` and `tsconfig.json` need not name them for a build or a test run. A dev
 * server never runs this and leaves them in place: the root `.gitignore` keeps them out of the status and the
 * formatter, and the type check during dev stays open (issue #1077).
 */
export const removeLeakedTypings = Effect.fn('removeLeakedTypings')(function* (directory: string, appDirectory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const typings = path.join(directory, '.react-router');
  const written = path.resolve(typings, 'types', path.relative(directory, appDirectory));

  if (!pipe(path.relative(typings, written), String.startsWith('..')) || !(yield* fileSystem.exists(written))) {
    return;
  }

  const entries = yield* fileSystem.readDirectory(written, {
    recursive: true,
  });

  yield* Effect.forEach(
    Array.filter(entries, (entry) => {
      return path.basename(entry) === TYPINGS_FOLDER;
    }),
    (entry) => {
      return fileSystem.remove(path.join(written, entry), {
        force: true,
        recursive: true,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
