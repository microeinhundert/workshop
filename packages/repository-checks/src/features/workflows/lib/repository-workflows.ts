import type { PackageManifest } from '@microeinhundert/workspaces';
import { Array, Effect, FileSystem, Option, Order, Path, pipe, String, Tuple } from 'effect';

import { decodeAction, decodeWorkflow, type NamedWorkflow } from '#src/features/workflows/model/workflow.ts';

/**
 * The repository's workflows folder, relative to its root.
 */
const WORKFLOWS_FOLDER = '.github/workflows';

/**
 * The repository's folder of composite actions, relative to its root: each action is `<name>/action.yml` in it.
 */
const ACTIONS_FOLDER = '.github/actions';

/**
 * The file of a composite action in its folder.
 */
const ACTION_FILE = 'action.yml';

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

/**
 * Every composite action of the repository's actions folder, decoded as a workflow of one job, `runs`, that holds the
 * action's steps, each with its path below `.github` (`actions/install/action.yml`), in the order of the names; none
 * where the repository has no such folder. The checks of what steps use read these beside the workflows, since an
 * action's steps run in the job that uses it.
 */
export const repositoryActions = Effect.fn('repositoryActions')(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(root, ACTIONS_FOLDER);

  // A missing folder matches nothing, and a file directly in the folder is no action folder to look into.
  const matches = yield* fileSystem.glob(`*/${ACTION_FILE}`, {
    root: folder,
  });

  const files = Array.sort(matches, Order.String);

  return yield* Effect.forEach(
    files,
    (file) => {
      return Effect.map(Effect.flatMap(fileSystem.readFileString(path.join(folder, file)), decodeAction), (action): NamedWorkflow => {
        return Tuple.make(`actions/${file}`, {
          jobs: {
            runs: {
              steps: action.runs.steps ?? [],
            },
          },
        });
      });
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * The repository's workflows and then its composite actions, as {@link repositoryWorkflows} and
 * {@link repositoryActions} read them: everything whose steps run in a job.
 */
export const repositoryWorkflowsAndActions = Effect.fn('repositoryWorkflowsAndActions')(function* (root: string) {
  const [workflows, actions] = yield* Effect.all([repositoryWorkflows(root), repositoryActions(root)], {
    concurrency: 'unbounded',
  });

  return [...workflows, ...actions];
});
