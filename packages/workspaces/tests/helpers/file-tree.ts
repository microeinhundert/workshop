import { Effect, FileSystem, Path, Predicate, Record, Schema } from 'effect';

/**
 * The files of a fixture directory, by path relative to its root: a
 * string is written as it is, any other JSON value as a manifest.
 */
export type FileTree = { readonly [File in string]: Schema.Json };

/**
 * Encodes a JSON value as text.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Json));

/**
 * The text a file of a tree holds.
 */
const fileText = (content: Schema.Json) => {
  if (Predicate.isString(content)) {
    return Effect.succeed(content);
  }

  return encodeJson(content);
};

/**
 * A temporary directory, removed when the test's scope closes, holding the files of
 * a tree. The test-kit package has the same helper, but this package is a `config`
 * package, which the `workspace-boundaries` Check keeps from depending on it.
 */
export const fileTree = Effect.fn('fileTree')(function* (files: FileTree) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fileSystem.makeTempDirectoryScoped();

  yield* Effect.forEach(
    Record.toEntries(files),
    ([file, content]) => {
      return Effect.gen(function* () {
        const text = yield* fileText(content);

        yield* fileSystem.makeDirectory(path.dirname(path.join(root, file)), {
          recursive: true,
        });
        yield* fileSystem.writeFileString(path.join(root, file), text);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return root;
});
