import { assert } from '@effect/vitest';
import { Config, Effect, FileSystem, Path, pipe, Record, String } from 'effect';

/**
 * The folder of the files the guides embed, relative to this module.
 */
const EXAMPLES = ['..', '..', 'examples'];

/**
 * Files of a repository, by their path in it.
 */
export type RepositoryFiles = { readonly [File in string]: string };

/**
 * The absolute path of a file of `examples/`.
 */
export const examplePath = Effect.fn('examplePath')(function* (file: string) {
  const path = yield* Path.Path;

  return path.resolve(import.meta.dirname, ...EXAMPLES, file);
});

/**
 * The text of a file of `examples/`.
 */
export const exampleText = Effect.fn('exampleText')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const location = yield* examplePath(file);

  return yield* fileSystem.readFileString(location);
});

/**
 * The name an example configuration has at the root of a repository:
 * `harness.config.json` for JSON, else `harness.config.ts`.
 */
export const configName = (example: string) => {
  if (pipe(example, String.endsWith('.json'))) {
    return 'harness.config.json';
  }

  return 'harness.config.ts';
};

/**
 * Whether a file of a repository is a program: one in a `bin` folder, such as npm's `node_modules/.bin`, or an adapter.
 */
const isProgram = (file: string) => {
  return pipe(file, String.includes('bin/')) || pipe(file, String.startsWith('adapters/'));
};

/**
 * Writes the given files into the folder.
 */
export const writeFiles = Effect.fn('writeFiles')(function* (folder: string, files: RepositoryFiles) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    Record.toEntries(files),
    Effect.fnUntraced(function* ([file, text]: readonly [string, string]) {
      yield* fileSystem.makeDirectory(path.dirname(path.join(folder, file)), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(folder, file), text, {
        mode: isProgram(file) ? 0o755 : 0o644,
      });
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Whether the run writes the outputs of the examples anew instead of comparing them.
 */
const writesOutputs = Config.Boolean('WRITE_EXAMPLES').pipe(Config.withDefault(false));

/**
 * Holds what a step printed to the file of `examples/` a page shows, or writes the file under `WRITE_EXAMPLES`.
 */
export const assertShown = Effect.fn('assertShown')(function* (output: string, printed: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const isWriting = yield* writesOutputs;

  assert.notStrictEqual(printed, '\n', `the step of ${output} printed nothing`);

  if (isWriting) {
    const location = yield* examplePath(output);

    yield* fileSystem.makeDirectory(path.dirname(location), {
      recursive: true,
    });
    yield* fileSystem.writeFileString(location, printed);
  }

  const expected = yield* exampleText(output);

  assert.strictEqual(printed, expected, `${output} is not what the step printed`);
});
