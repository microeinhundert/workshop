import { type Deadline, timeLeft } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Equivalence, Option, String } from 'effect';

import type { FailMode } from '#src/features/hook/model/policy.ts';
import { runLinter } from '#src/features/lint/api/linter-program.ts';
import type { LinterOwner } from '#src/features/lint/lib/linter-records.ts';
import { brokenProblem, failedProblem, type LinterEnd, type LinterRun, type LintProblem, missingProblem, uncheckedProblem, unfinishedProblem } from '#src/features/lint/model/lint-problem.ts';
import { fillLinter, type LintedFiles, type Linter, linterRuns } from '#src/features/lint/model/linter.ts';
import { uncheckedFiles } from '#src/features/lint/model/unchecked-files.ts';
import { readyCommand } from '#src/features/project-tool/lib/tool-command.ts';
import type { ToolCommand } from '#src/features/project-tool/model/project-tool.ts';
import type { OutputLimits } from '#src/features/scoped-check/model/output-limit.ts';

/**
 * A linter with the changed files it takes, and those its result hangs on: the files its globs and its `rerunOn` take,
 * a deleted one too, in one order whatever git lists first.
 */
export interface PlannedLinter {
  readonly files: LintedFiles;
  readonly linter: Linter;
  readonly watched: readonly string[];
}

/**
 * A stop whose linters run: whose they are and where, and how much of their output the agent is shown.
 */
export interface LintStop extends LinterOwner {
  /**
   * The commit the changes are counted from, which `{diff_base}` stands for.
   */
  readonly commit: string;
  /**
   * When the linters' time is up, which they share.
   */
  readonly deadline: Deadline;
  /**
   * What a linter that had no time to end does to the turn: it holds it where the Policy fails `closed`.
   */
  readonly failMode: FailMode;
  readonly limits: OutputLimits;
}

/**
 * A linter that runs, with the time it had left when it began.
 */
interface RunningLinter {
  readonly had: Duration.Duration;
  readonly linter: Linter;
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
 * Runs a linter's command to its end and answers what it objects to: nothing when it passes.
 */
const runToEnd = (root: string, linter: Linter, command: ToolCommand) => {
  return runLinter(root, command).pipe(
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
};

/**
 * Runs what answers a linter's objection within the time left until the deadline: one that has not ended then is
 * stopped, and none is started once the time is up, which are objections of their own.
 */
const inTimeLeft = Effect.fnUntraced(function* <Failure, Requirements>(deadline: Deadline, had: Duration.Duration, run: Effect.Effect<Option.Option<RunObjection>, Failure, Requirements>) {
  const left = yield* timeLeft(deadline);
  const ended = Duration.isZero(left) ? Option.none() : yield* Effect.timeoutOption(run, left);

  return Option.getOrElse(ended, () => {
    return Option.some<RunObjection>((linterRun) => {
      return unfinishedProblem(linterRun, had);
    });
  });
});

/**
 * Runs a linter once on the given files and answers what it objects to: nothing when it passes. Fails with
 * `ToolProgramMissing` when its program is not installed.
 */
const lintOnce = Effect.fnUntraced(function* ({ commit, deadline, limits, root }: LintStop, { had, linter }: RunningLinter, files: LintedFiles) {
  const { command, program } = yield* readyCommand(linter, root, fillLinter(files, commit));
  const objection = yield* inTimeLeft(deadline, had, runToEnd(root, linter, command));

  return Option.map(objection, (problemOf) => {
    return problemOf({
      command: [program, ...Array.drop(command, 1)],
      limits,
      linter,
    });
  });
});

/**
 * Whether two problems of a linter are one: the same problem, or two runs that had no time to end.
 */
const sameProblem = Equivalence.make<LintProblem>((one, other) => {
  return one.step === 'finish' && other.step === 'finish';
});

/**
 * The problems of a linter's runs, of which those that had no time to end are one.
 */
const problemsOf = (runs: readonly Option.Option<LintProblem>[]) => {
  return Array.dedupeWith(Array.getSomes(runs), sameProblem);
};

/**
 * Runs a linter on the changed files it takes, a list too long for one command line in several runs, one after another
 * and all of them while there is time, and answers what they object to. A linter whose program is not installed objects
 * to that alone.
 */
export const lintWith = Effect.fnUntraced(
  function* (stop: LintStop, { files, linter }: PlannedLinter) {
    const running: RunningLinter = {
      had: yield* timeLeft(stop.deadline),
      linter,
    };

    const runs = yield* Effect.forEach(
      linterRuns(linter, files),
      (batch) => {
        return lintOnce(stop, running, batch);
      },
      {
        concurrency: 1,
      },
    );

    return problemsOf(runs);
  },
  Effect.catchTag('ToolProgramMissing', (missing) => {
    return Effect.succeed([missingProblem(missing)]);
  }),
);
