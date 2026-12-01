import { Array, Effect, FileSystem, Order, Path, pipe, Schema, String, Tuple } from 'effect';

/**
 * The repository root, four folders above this file's folder.
 */
const ROOT = ['..', '..', '..', '..'];

/**
 * The repository's workflows folder.
 */
const WORKFLOWS = [...ROOT, '.github', 'workflows'];

/**
 * Reads the root `package.json` as far as its `check` script.
 */
const decodeRootManifest = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      scripts: Schema.Struct({
        check: Schema.String,
      }),
    }),
  ),
);

/**
 * The text of a workflow in the repository's workflows folder.
 */
export const workflowText = Effect.fnUntraced(function* (name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(import.meta.dirname, ...WORKFLOWS, name));
});

/**
 * The text of every workflow in the repository's workflows folder, each with its file name.
 */
export const workflowTexts = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fileSystem.readDirectory(path.join(import.meta.dirname, ...WORKFLOWS));
  const workflows = pipe(names, Array.filter(String.endsWith('.yml')), Array.sort(Order.String));

  return yield* Effect.forEach(
    workflows,
    (name) => {
      return Effect.map(workflowText(name), (text) => {
        return Tuple.make(name, text);
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The root `package.json`'s `check` script, the command line `npm run check` runs.
 */
export const rootCheckScript = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const manifest = yield* Effect.flatMap(fileSystem.readFileString(path.join(import.meta.dirname, ...ROOT, 'package.json')), decodeRootManifest);

  return manifest.scripts.check;
});
