import { Array, Effect, FileSystem } from 'effect';

import { textFiles } from '#src/shared/api/text-files.ts';

/**
 * The problems `problemsOf` finds in the text files the given paths name (a file, or the files below a folder), in
 * order, each with its file.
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
