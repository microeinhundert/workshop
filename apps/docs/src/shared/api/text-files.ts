import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

/**
 * The files of a docs folder that hold text a reader sees: the pages, written or built, the examples they embed, the
 * code that writes the landing page, and the metadata of the sidebar.
 */
const READ_EXTENSIONS = ['.html', '.md', '.mdx', '.ts', '.tsx', '.json', '.jsonc', '.sh'];

/**
 * Whether a path names a text file a reader sees.
 */
const isText = (name: string) => {
  return Array.some(READ_EXTENSIONS, (extension) => {
    return pipe(name, String.endsWith(extension));
  });
};

/**
 * The text files a path names, in order: the path itself where it is such a file, the ones below it where it is a
 * folder.
 */
export const textFiles = Effect.fn('textFiles')(function* (location: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const info = yield* fileSystem.stat(location);

  if (info.type !== 'Directory') {
    return Array.filter([location], isText);
  }

  const names = yield* fileSystem.readDirectory(location, {
    recursive: true,
  });

  return pipe(
    Array.filter(names, isText),
    Array.sort(String.Order),
    Array.map((name) => {
      return path.join(location, name);
    }),
  );
});
