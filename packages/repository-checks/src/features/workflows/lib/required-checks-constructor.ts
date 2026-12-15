import { decodeRequiredChecksText, REQUIRED_CHECKS_FILE } from '@microeinhundert/agent-kit/required-checks';
import { checkConstructor, type CheckContext, type Finding, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, FileSystem, Path, Tuple } from 'effect';

import { repositoryWorkflows } from '#src/features/workflows/lib/repository-workflows.ts';
import { pullRequestCheckNames } from '#src/features/workflows/lib/workflow-checks.ts';

/**
 * The finding of a required checks' file that names no check.
 */
const NONE_REQUIRED: Finding = {
  fix: 'List the names of the checks a pull request needs in its `names`.',
  message: `${REQUIRED_CHECKS_FILE} names no required check, so the merge gate waits for none.`,
  subject: REQUIRED_CHECKS_FILE,
};

/**
 * What the Check reports of the required names and the names the workflows report on a pull request: a list that
 * requires nothing, else each required name no pull request run reports.
 */
const unreportedChecks = (required: readonly string[], reported: readonly string[]): readonly Finding[] => {
  if (Array.isReadonlyArrayEmpty(required)) {
    return [NONE_REQUIRED];
  }

  return Array.map(Array.difference(required, reported), (name): Finding => {
    return {
      fix: `Name a job of a workflow that runs on every pull request (a \`pull_request\` or \`pull_request_target\` trigger with no \`paths\`, \`branches\` or filtering \`types\`, a job that calls no reusable workflow and has no \`\${{ }}\` expression in its name) after this check, with its \`name:\` or, without one, its key, or take the name out of ${REQUIRED_CHECKS_FILE}.`,
      message: `${name} is a required check of the merge gate, but no job of a workflow a pull request triggers reports it, so no pull request could ever be merged.`,
      subject: name,
    };
  });
};

/**
 * What the Check finds in the repository.
 */
const requiredChecksUnreported = Effect.fnUntraced(function* (context: CheckContext) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(context.root, REQUIRED_CHECKS_FILE));
  const required = yield* decodeRequiredChecksText(text);
  const workflows = yield* repositoryWorkflows(context.root);

  const reported = Array.flatMap(workflows, (named) => {
    return pullRequestCheckNames(Tuple.get(named, 1));
  });

  return unreportedChecks(required.names, reported);
});

/**
 * Builds the `required-checks` Check: every name the merge gate requires is the `name:` (or, without one, the key) of a
 * job of a workflow triggered by `pull_request` or `pull_request_target`, since a check no pull request run reports is
 * never there to wait for, and the list names at least one.
 */
export const REQUIRED_CHECKS_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: requiredChecksUnreported,
    };
  },
  name: 'required-checks',
  options: NoOptionsSchema,
});
