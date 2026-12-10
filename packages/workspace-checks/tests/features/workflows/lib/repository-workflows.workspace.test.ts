import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { repositoryAt, workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Effect, Option } from 'effect';

import { repositoryWorkflows, rootCheckScript } from '#src/features/workflows/lib/repository-workflows.ts';
import { callingJobs, checksMissingFromCi, ungrantedPermissions, unpinnedActions, unsavedCacheKeys } from '#src/features/workflows/lib/workflow-checks.ts';

/**
 * The workflow that runs the repository's gates on main and that release workflows call to verify a commit.
 */
const CI = 'ci.yml';

layer(NodeServices.layer)("The repository's workflows", (it) => {
  it.effect('run every check of the root `check` script in CI, the root format check and the boundaries included, and its suites with coverage', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);
      const repository = yield* repositoryAt(root);

      const script = yield* Option.match(rootCheckScript(repository.manifest), {
        onNone: () => {
          return Effect.die('The root package.json has no `check` script.');
        },
        onSome: Effect.succeed,
      });

      const workflows = yield* repositoryWorkflows(root);

      const ci = yield* Option.match(
        Array.findFirst(workflows, ([file]) => {
          return file === CI;
        }),
        {
          onNone: () => {
            return Effect.die(`The repository has no ${CI}.`);
          },
          onSome: ([, workflow]) => {
            return Effect.succeed(workflow);
          },
        },
      );

      assert.deepStrictEqual(checksMissingFromCi(script, ci), []);
    });
  });

  it.effect('pin every action, called workflow and image to a full commit or digest', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);
      const workflows = yield* repositoryWorkflows(root);

      assert.deepStrictEqual(unpinnedActions(workflows), []);
    });
  });

  it.effect('restore only cache keys some workflow saves', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);
      const workflows = yield* repositoryWorkflows(root);

      assert.deepStrictEqual(unsavedCacheKeys(workflows), []);
    });
  });

  it.effect('grant every permission CI’s jobs ask for wherever they call CI, since a called workflow gets no more than its caller grants', () => {
    return Effect.gen(function* () {
      const root = yield* workspaceRoot(import.meta.dirname);
      const workflows = yield* repositoryWorkflows(root);

      assert.isNotEmpty(callingJobs(workflows, CI));
      assert.deepStrictEqual(ungrantedPermissions(workflows, CI), []);
    });
  });
});
