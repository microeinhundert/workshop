import { Effect, FileSystem, Option } from 'effect';
import { Command } from 'effect/cli';

import manifest from '#package.json' with { type: 'json' };
import { readOptionalVariable } from '#src/shared/api/environment-variable.ts';
import { shippedWorkflow, WRITE_COPY } from '#src/shared/api/shipped-workflow.ts';
import { WorkflowSkew } from '#src/shared/model/workflow-failures.ts';

/**
 * Fails where the workflow file that runs the command is not the one this release of release-kit ships: each job of
 * the workflow sets `RELEASE_KIT_WORKFLOW` to the file it runs (`job.workflow_file_path` in its checkout); outside the
 * workflow (a maintainer's machine, a test) the variable is unset or empty and nothing is checked.
 */
const checkWorkflowFile = Effect.fn('checkWorkflowFile')(function* () {
  const workflow = yield* readOptionalVariable('RELEASE_KIT_WORKFLOW');

  if (Option.isNone(workflow)) {
    return;
  }

  const fileSystem = yield* FileSystem.FileSystem;
  const shipped = yield* shippedWorkflow();

  const running = yield* fileSystem.readFileString(workflow.value).pipe(
    Effect.mapError((cause) => {
      return WorkflowSkew.make({
        fix: WRITE_COPY,
        message: `release-kit ${manifest.version} cannot read the workflow file this job runs, ${workflow.value}, to check that it is the one release-kit ships: ${cause.message}`,
      });
    }),
  );

  if (running === shipped) {
    return;
  }

  return yield* WorkflowSkew.make({
    fix: WRITE_COPY,
    message: `The workflow file this job runs, ${workflow.value}, differs from the workflow release-kit ${manifest.version} ships, so its jobs may expect other commands and outputs.`,
  });
});

/**
 * A command that first refuses to run under a workflow file other than the one release-kit ships
 * ({@link checkWorkflowFile}), before it reads or writes anything else.
 */
export const withWorkflowFile = <const Name extends string, Input, ContextInput, Failure, Requirements>(command: Command.Command<Name, Input, ContextInput, Failure, Requirements>) => {
  return Command.provideEffectDiscard(command, checkWorkflowFile());
};
