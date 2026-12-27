import { Array, Effect, Option, String } from 'effect';

import { runLinter } from '#src/features/lint/api/linter-program.ts';
import { brokenProblem, failedProblem, type LinterEnd, type LinterRun, type LintProblem, missingProblem, uncheckedProblem } from '#src/features/lint/model/lint-problem.ts';
import { fillLinter, type LintedFiles, type Linter, linterRuns } from '#src/features/lint/model/linter.ts';
import { uncheckedFiles } from '#src/features/lint/model/unchecked-files.ts';
import { readyCommand } from '#src/features/project-tool/lib/tool-command.ts';
import type { OutputLimits } from '#src/features/scoped-check/model/output-limit.ts';

/**
 * A linter with the changed files it takes.
 */
export interface PlannedLinter {
  readonly files: LintedFiles;
  readonly linter: Linter;
}

/**
 * Where the linters of a stop run, and how much of their output the agent is shown.
 */
export interface LintPlace {
  /**
   * The commit the changes are counted from, which `{diff_base}` stands for.
   */
  readonly commit: string;
  readonly limits: OutputLimits;
  readonly root: string;
}

/**
 * What a run of a linter objects to, once the run is known.
 */
type RunObjection = (run: LinterRun) => LintProblem;

/**
 * What a linter that ended objects to: nothing after exit code 0, unless it says that it left files unchecked.
 */
const endedObjection = (linter: Linter) => {
  return (end: LinterEnd): Option.Option<RunObjection> => {
    if (end.exitCode !== 0) {
      return Option.some((run) => {
        return failedProblem(run, end);
      });
    }

    return Option.map(uncheckedFiles(linter.findings, end.output), (why): RunObjection => {
      return (run) => {
        return uncheckedProblem(run, why, end.output);
      };
    });
  };
};

/**
 * What a linter that never gave an exit code objects to, with what became of it and what it wrote until then.
 */
const brokenObjection = (ending: string, output: string) => {
  return Effect.succeedSome<RunObjection>((run) => {
    return brokenProblem(run, ending, output);
  });
};

/**
 * Runs a linter once on the given files and answers what it objects to: nothing when it passes. Fails with
 * `ToolProgramMissing` when its program is not installed.
 */
const lintOnce = Effect.fnUntraced(function* (place: LintPlace, { files, linter }: PlannedLinter) {
  const { command, program } = yield* readyCommand(linter, place.root, fillLinter(files, place.commit));

  const objection = yield* runLinter(place.root, command).pipe(
    Effect.map(endedObjection(linter)),
    Effect.catchTags({
      // The reason alone: the error's message repeats the whole command, as long as its list of files is.
      PlatformError: ({ reason }) => {
        return brokenObjection(`could not be run (${reason._tag})`, '');
      },
      ProcessSignalled: ({ signal, stderr, stdout }) => {
        return brokenObjection(`was ended by ${signal}`, String.concat(stdout, stderr));
      },
    }),
  );

  return Option.map(objection, (problemOf) => {
    return problemOf({
      command: [program, ...Array.drop(command, 1)],
      limits: place.limits,
      linter,
    });
  });
});

/**
 * Runs a linter on the changed files it takes, a list too long for one command line in several runs, one after another
 * and all of them, and answers what they object to. A linter whose program is not installed objects to that alone.
 */
export const lintWith = (place: LintPlace, { files, linter }: PlannedLinter) => {
  return Effect.forEach(
    linterRuns(linter, files),
    (batch) => {
      return lintOnce(place, {
        files: batch,
        linter,
      });
    },
    {
      concurrency: 1,
    },
  ).pipe(
    Effect.map(Array.getSomes),
    Effect.catchTag('ToolProgramMissing', (missing) => {
      return Effect.succeed([missingProblem(missing)]);
    }),
  );
};
