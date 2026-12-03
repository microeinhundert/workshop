import { Effect, FileSystem, Path, Predicate, Record, Schema } from 'effect';

/**
 * The files of a fixture directory, by path relative to its root: a string is written verbatim, any other JSON value
 * as a manifest, indented by two spaces and ended by a line break as npm writes one.
 */
export type FileTree = {
  readonly [Key in string]: Schema.Json;
};

/**
 * JSON as text, indented by two spaces as npm writes manifests.
 */
const JsonTextSchema = Schema.fromJsonString(Schema.Json, {
  space: 2,
});

/**
 * Encodes JSON as text.
 */
const encodeJsonText = Schema.encodeEffect(JsonTextSchema);

/**
 * Decodes JSON text.
 */
const decodeJsonText = Schema.decodeEffect(JsonTextSchema);

/**
 * The text a file of a tree holds.
 */
const fileText = (content: Schema.Json) => {
  if (Predicate.isString(content)) {
    return Effect.succeed(content);
  }

  return Effect.map(encodeJsonText(content), (encoded) => {
    return `${encoded}\n`;
  });
};

/**
 * Writes the files of a tree below a root, creating their folders.
 */
export const writeFiles = Effect.fnUntraced(function* (root: string, files: FileTree) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    Record.toEntries(files),
    ([file, content]) => {
      return Effect.gen(function* () {
        const text = yield* fileText(content);
        const target = path.join(root, file);

        yield* fileSystem.makeDirectory(path.dirname(target), {
          recursive: true,
        });

        yield* fileSystem.writeFileString(target, text);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * A temporary directory, removed when the test's scope closes, that holds the given files. Its path is the resolved one
 * (`realPath`), since the temporary folder is reached through a symbolic link on macOS (`/var` is `/private/var`) and a
 * test compares the path with one the code under test resolved.
 */
export const temporaryDirectory = Effect.fnUntraced(function* (files: FileTree = {}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const made = yield* fileSystem.makeTempDirectoryScoped();
  const root = yield* fileSystem.realPath(made);

  yield* writeFiles(root, files);

  return root;
});

/**
 * The JSON a file below a root holds.
 */
export const readJson = Effect.fnUntraced(function* (root: string, file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, file));

  return yield* decodeJsonText(text);
});
