import { Array, Effect, FileSystem, Order, Path, pipe, Schema, String, Tuple } from 'effect';

import { decodeWorkflow, type NamedWorkflow } from '#src/features/workflows/model/workflow.ts';

/**
 * The repository's workflows folder, relative to its root.
 */
const WORKFLOWS_FOLDER = '.github/workflows';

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
 * The root `package.json`'s `check` script, the command line `npm run check` runs.
 */
export const rootCheckScript = Effect.fn('rootCheckScript')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(root, 'package.json'));
  const manifest = yield* decodeRootManifest(text);

  return manifest.scripts.check;
});

/**
 * Every workflow of the repository's workflows folder, decoded, each with its file name, in the order of the names.
 */
export const repositoryWorkflows = Effect.fn('repositoryWorkflows')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(root, WORKFLOWS_FOLDER);
  const names = yield* fileSystem.readDirectory(folder);
  const files = pipe(names, Array.filter(String.endsWith('.yml')), Array.sort(Order.String));

  return yield* Effect.forEach(
    files,
    (file) => {
      return Effect.map(Effect.flatMap(fileSystem.readFileString(path.join(folder, file)), decodeWorkflow), (workflow): NamedWorkflow => {
        return Tuple.make(file, workflow);
      });
    },
    {
      concurrency: 'unbounded',
    },
  );
});
