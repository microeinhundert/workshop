import { Array, Effect, FileSystem, Path, pipe, String } from 'effect';

/**
 * The files of a docs folder that hold text a reader sees: the pages, written or built, the examples they embed, and
 * the metadata of the sidebar.
 */
const READ_EXTENSIONS = ['.html', '.md', '.mdx', '.ts', '.tsx', '.json', '.jsonc', '.sh'];

/**
 * The text files below a folder, as paths that start with it, in order.
 */
const textFiles = Effect.fn('textFiles')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const names = yield* fileSystem.readDirectory(folder, {
    recursive: true,
  });

  const texts = Array.filter(names, (name) => {
    return Array.some(READ_EXTENSIONS, (extension) => {
      return pipe(name, String.endsWith(extension));
    });
  });

  return pipe(
    texts,
    Array.sort(String.Order),
    Array.map((name) => {
      return path.join(folder, name);
    }),
  );
});

/**
 * The problems `problemsOf` finds in the text files below the given folders, in order, each with its file.
 */
export const problemsInTextFiles = Effect.fn('problemsInTextFiles')(function* (folders: readonly string[], problemsOf: (text: string) => readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;

  const found = yield* Effect.forEach(folders, textFiles, {
    concurrency: 1,
  });

  const problems = yield* Effect.forEach(
    Array.flatten(found),
    Effect.fnUntraced(function* (file: string) {
      const text = yield* fileSystem.readFileString(file);

      return Array.map(problemsOf(text), (problem) => {
        return `${file}: ${problem}`;
      });
    }),
    {
      concurrency: 1,
    },
  );

  return Array.flatten(problems);
});
