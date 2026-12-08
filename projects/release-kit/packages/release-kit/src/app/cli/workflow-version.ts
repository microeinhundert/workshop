import { Effect, Option } from 'effect';
import { Command } from 'effect/cli';

import manifest from '#package.json' with { type: 'json' };
import { readSetVariable } from '#src/shared/api/set-variable.ts';
import { WorkflowVersionSkew } from '#src/shared/model/workflow-failures.ts';

/**
 * Fails where the reusable workflow that runs the command is of another release-kit version than the command line:
 * the workflow reads release-kit's version at its own ref and sets it as `RELEASE_KIT_WORKFLOW_VERSION`; outside the
 * workflow (a maintainer's machine, a test) the variable is unset or empty and nothing is checked.
 */
const checkWorkflowVersion = Effect.fn('checkWorkflowVersion')(function* () {
  const workflow = yield* readSetVariable('RELEASE_KIT_WORKFLOW_VERSION');

  if (Option.isNone(workflow) || workflow.value === manifest.version) {
    return;
  }

  return yield* WorkflowVersionSkew.make({
    fix: `Point the thin workflow's \`uses:\` line at the reusable workflow of release-kit ${manifest.version}, or update the \`@microeinhundert/release-kit\` dependency to ${workflow.value}, so that both name one release.`,
    message: `release-kit ${manifest.version} runs under the reusable workflow of release-kit ${workflow.value}, whose jobs may expect other commands and outputs.`,
  });
});

/**
 * A command that first refuses to run under a reusable workflow of another release-kit version
 * ({@link checkWorkflowVersion}), before it reads or writes anything.
 */
export const withWorkflowVersion = <const Name extends string, Input, ContextInput, Failure, Requirements>(command: Command.Command<Name, Input, ContextInput, Failure, Requirements>) => {
  return Command.provideEffectDiscard(command, checkWorkflowVersion());
};
