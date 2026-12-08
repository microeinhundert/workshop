import { Config, Console, Context, Effect, FileSystem, Function, Layer, Option } from 'effect';

import { type Annotation, workflowCommand } from '#src/shared/model/annotation.ts';
import { RunnerWriteFailed } from '#src/shared/model/runner-failures.ts';

/**
 * The line that ends a multiline job output, which no output release-kit writes holds on a line of its own.
 */
const OUTPUT_DELIMITER = 'RELEASE_KIT_OUTPUT_END';

/**
 * Appends text to the file an environment variable names, doing nothing where the variable is not set (a local run).
 */
const appendTo = (fileSystem: FileSystem.FileSystem, variable: Option.Option<string>) => {
  return (text: string) => {
    return Option.match(variable, {
      onNone: Function.constant(Effect.void),
      onSome: (file) => {
        return fileSystem
          .writeFileString(file, text, {
            flag: 'a',
          })
          .pipe(
            Effect.mapError((error) => {
              return RunnerWriteFailed.make({
                fix: 'Run release-kit in a job step, where GitHub Actions makes the file writable, or unset the variable for a local run.',
                message: `release-kit could not write to ${file}: ${error.message}.`,
              });
            }),
          );
      },
    });
  };
};

/**
 * GitHub Actions' runner: outputs go to the file `GITHUB_OUTPUT` names and the summary to the one `GITHUB_STEP_SUMMARY`
 * names, annotations to standard error as workflow commands where `GITHUB_ACTIONS` is `true`; outside a job all three
 * are skipped, and the command's standard output and its printed failure are all there is.
 */
const make = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const outputFile = yield* Config.option(Config.NonEmptyString('GITHUB_OUTPUT'));
  const summaryFile = yield* Config.option(Config.NonEmptyString('GITHUB_STEP_SUMMARY'));
  const inJob = yield* Config.option(Config.NonEmptyString('GITHUB_ACTIONS'));
  const appendOutput = appendTo(fileSystem, outputFile);

  return {
    /**
     * Writes a notice, an annotation of the job that fails nothing, as GitHub Actions' `::notice::` workflow command on
     * standard error, which the runner reads as it reads standard output, so that standard output stays the command's
     * own (the plan's JSON).
     */
    notice: (message: string) => {
      return Console.error(
        workflowCommand({
          level: 'notice',
          message,
          title: 'release-kit',
        }),
      );
    },
    /**
     * Annotates the workflow run, as a failure that needs a person does with its fix; standard error, since standard
     * output carries the plan's JSON, and GitHub Actions reads workflow commands from both.
     */
    annotate: (annotation: Annotation): Effect.Effect<void> => {
      if (!Option.contains(inJob, 'true')) {
        return Effect.void;
      }

      return Console.error(workflowCommand(annotation));
    },
    /**
     * Sets the job output of the given name, such as the plan's JSON for the `plan` job.
     */
    output: (name: string, value: string): Effect.Effect<void, RunnerWriteFailed> => {
      return appendOutput(`${name}<<${OUTPUT_DELIMITER}\n${value}\n${OUTPUT_DELIMITER}\n`);
    },
    /**
     * Appends Markdown to the job summary.
     */
    summary: appendTo(fileSystem, summaryFile),
  };
});

/**
 * The CI runner a stage reports its job outputs, summary, notices and annotations to. Only this service knows the CI system, so the rest of
 * release-kit stays CI-neutral. `Runner.layer` is GitHub Actions' runner; a test gives one over its own state with
 * `Runner.of`.
 */
export class Runner extends Context.Service<Runner>()('@microeinhundert/release-kit/shared/api/runner', {
  make,
}) {
  static readonly layer = Layer.effect(this, this.make);
}
