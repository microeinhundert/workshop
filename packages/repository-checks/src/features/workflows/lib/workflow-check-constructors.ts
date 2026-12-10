import { checkConstructor, type CheckContext, type Finding } from '@microeinhundert/workspace-checks';
import { repositoryAt } from '@microeinhundert/workspaces';
import { Array, Effect, Option, Schema } from 'effect';

import { repositoryWorkflows, rootCheckScript } from '#src/features/workflows/lib/repository-workflows.ts';
import { callingJobs, checksMissingFromCi, ungrantedPermissions, unpinnedActions, unsavedCacheKeys } from '#src/features/workflows/lib/workflow-checks.ts';
import type { NamedWorkflow, Workflow } from '#src/features/workflows/model/workflow.ts';

/**
 * The workflow that runs the repository's gates on main and on every pull request, and that release workflows call to
 * verify a commit.
 */
const CI = 'ci.yml';

/**
 * The CI workflow's path, relative to the repository root.
 */
const CI_PATH = `.github/workflows/${CI}`;

/**
 * The options of the workflow checks: none, since they read this repository's own workflows.
 */
const NoOptionsSchema = Schema.Struct({});

/**
 * The workflow of the repository's workflows folder with the given file name, none where the folder lacks it.
 */
const workflowNamed = (workflows: readonly NamedWorkflow[], file: string) => {
  return Option.map(
    Array.findFirst(workflows, ([name]) => {
      return name === file;
    }),
    ([, workflow]) => {
      return workflow;
    },
  );
};

/**
 * The finding of a root manifest without a `check` script.
 */
const CHECK_SCRIPT_MISSING: Finding = {
  fix: 'Add the `check` script, the command line `npm run check` runs, to the root package.json.',
  message: 'The root package.json has no `check` script, so nothing tells which checks CI must run.',
  subject: 'package.json',
};

/**
 * The finding of a repository without the CI workflow.
 */
const CI_MISSING: Finding = {
  fix: `Add ${CI_PATH}, which runs the root \`check\` script’s tasks on every pull request.`,
  message: `The repository has no ${CI_PATH}, so CI runs none of the root \`check\` script’s tasks.`,
  subject: CI_PATH,
};

/**
 * What the CI coverage check reports of the root `check` script and the CI workflow: either missing, else each task of
 * the script CI does not run.
 */
const ciCoverage = (script: Option.Option<string>, ci: Option.Option<Workflow>): readonly Finding[] => {
  if (Option.isNone(script)) {
    return [CHECK_SCRIPT_MISSING];
  }

  if (Option.isNone(ci)) {
    return [CI_MISSING];
  }

  return Array.map(checksMissingFromCi(script.value, ci.value), (task): Finding => {
    return {
      fix: `Run it in a step of ${CI_PATH}, a task of the root \`check\` script in its \`turbo run\` (\`test\` as \`test:coverage\`) and \`turbo boundaries\` as a command of its own.`,
      message: `The root \`check\` script runs ${task}, which no step of ${CI_PATH} runs, so CI lets a pull request pass without it.`,
      subject: task,
    };
  });
};

/**
 * What the CI coverage check finds in the repository.
 */
const uncoveredChecks = Effect.fnUntraced(function* (context: CheckContext) {
  const repository = yield* repositoryAt(context.root);
  const workflows = yield* repositoryWorkflows(context.root);

  return ciCoverage(rootCheckScript(repository.manifest), workflowNamed(workflows, CI));
});

/**
 * Builds the `ci-covers-check` Check: every task the root `check` script runs with `turbo run` is run by a step of the
 * CI workflow, its `test` as `test:coverage`, and its `turbo boundaries` too, so a check added to `npm run check` is
 * not left out of CI.
 */
export const CI_COVERS_CHECK_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: uncoveredChecks,
    };
  },
  name: 'ci-covers-check',
  options: NoOptionsSchema,
});

/**
 * Builds the `pinned-actions` Check: every action and reusable workflow of another repository is used at a full
 * commit, and every Docker image by its digest; a reference into this repository (`./…`) is pinned by the commit
 * itself.
 */
export const PINNED_ACTIONS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.map(repositoryWorkflows(context.root), (workflows) => {
          return Array.map(unpinnedActions(workflows), (unpinned): Finding => {
            return {
              fix: 'Pin it to a full commit (`owner/repo@<40 hex digits> # v1.2.3`), or an image to its digest (`docker://image@sha256:<digest>`).',
              message: `${unpinned} is not pinned to a full commit or digest: a tag or a branch can move to other code after review.`,
              subject: unpinned,
            };
          });
        });
      },
    };
  },
  name: 'pinned-actions',
  options: NoOptionsSchema,
});

/**
 * Builds the `saved-cache-keys` Check: every `key:` an `actions/cache/restore` step asks for is one some
 * `actions/cache/save` step writes, and every `restore-keys:` line a prefix of one, since a restore nothing saves
 * always misses without a message.
 */
export const SAVED_CACHE_KEYS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.map(repositoryWorkflows(context.root), (workflows) => {
          return Array.map(unsavedCacheKeys(workflows), (unsaved): Finding => {
            return {
              fix: 'Save the key in an `actions/cache/save` step of the workflows, or restore a key one of them saves.',
              message: `${unsaved} is restored, but no \`actions/cache/save\` step of any workflow saves it, so the restore always misses.`,
              subject: unsaved,
            };
          });
        });
      },
    };
  },
  name: 'saved-cache-keys',
  options: NoOptionsSchema,
});

/**
 * What the permissions check reports: a CI workflow no job calls, else each permission a job of CI asks for that a job
 * calling it does not grant.
 */
const callerPermissions = (workflows: readonly NamedWorkflow[]): readonly Finding[] => {
  if (Array.isReadonlyArrayEmpty(callingJobs(workflows, CI))) {
    return [
      {
        fix: `Call ${CI} from the workflows that verify a commit before they release it, or remove the Check from the configuration.`,
        message: `No job of the workflows calls ${CI}, so no caller’s permissions are checked.`,
        subject: CI,
      },
    ];
  }

  return Array.map(ungrantedPermissions(workflows, CI), (ungranted): Finding => {
    return {
      fix: 'Grant the scope in the calling job’s `permissions:` block (or its workflow’s, when the job has none).',
      message: `${ungranted} is asked for by a job of ${CI}, but the job that calls ${CI} does not grant it, and a called workflow gets no more than its caller grants.`,
      subject: ungranted,
    };
  });
};

/**
 * Builds the `ci-caller-permissions` Check: a job that calls the CI workflow grants every scope CI's jobs ask for,
 * since a called workflow gets no more than its caller grants (a job without a `permissions:` block grants its
 * workflow's).
 */
export const CI_CALLER_PERMISSIONS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.map(repositoryWorkflows(context.root), callerPermissions);
      },
    };
  },
  name: 'ci-caller-permissions',
  options: NoOptionsSchema,
});
