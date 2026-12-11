import type { PackageManifest } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, String, Tuple } from 'effect';

import { decodeWorkflow, type NamedWorkflow } from '#src/features/workflows/model/workflow.ts';

/**
 * The repository's workflows folder, relative to its root.
 */
const WORKFLOWS_FOLDER = '.github/workflows';

/**
 * The root `package.json`'s `check` script, the command line `npm run check` runs, none where it has none.
 */
export const rootCheckScript = (manifest: PackageManifest): Option.Option<string> => {
  return Option.fromUndefinedOr(manifest.scripts?.check);
};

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
