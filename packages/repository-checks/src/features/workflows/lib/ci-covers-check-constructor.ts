import { checkConstructor, type CheckContext, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { repositoryAt } from '@microeinhundert/workspaces';
import { Array, Effect, Option } from 'effect';

import { checksMissingFromCi } from '#src/features/workflows/lib/ci-covers-check.ts';
import { repositoryWorkflows, rootCheckScript } from '#src/features/workflows/lib/repository-workflows.ts';
import type { NamedWorkflow, Workflow } from '#src/features/workflows/model/workflow.ts';

/**
 * The workflow that runs the repository's gates on main and on every pull request.
 */
const CI = 'ci.yml';

/**
 * The CI workflow's path, relative to the repository root.
 */
const CI_PATH = `.github/workflows/${CI}`;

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
 * What the CI coverage check reports of the root `check` script and the CI
 * workflow: either missing, else each task of the script CI does not run.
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
 * Builds the `ci-covers-check` Check: every task the root `check` script runs with
 * `turbo run` is run by a step of the CI workflow, its `test` as `test:coverage`, and
 * its `turbo boundaries` too, so a check added to `npm run check` is not left out of CI.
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
