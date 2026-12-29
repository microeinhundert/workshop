import { Array, Duration, Function, Option, type Predicate, String } from 'effect';

import { foldFindings } from '#src/features/lint/model/finding-folding.ts';
import type { Linter } from '#src/features/lint/model/linter.ts';
import { missingProgramText } from '#src/features/project-tool/model/missing-program.ts';
import type { ToolProgramMissing } from '#src/features/project-tool/model/project-tool-failures.ts';
import type { ToolCommand } from '#src/features/project-tool/model/project-tool.ts';
import { unfinishedText } from '#src/features/scoped-check/model/check-timeout.ts';
import { limitOutput, type OutputLimits } from '#src/features/scoped-check/model/output-limit.ts';
import { countedNoun } from '#src/shared/model/counted-noun.ts';
import { commandSpan, shownName, shownWords } from '#src/shared/model/printed-text.ts';

/**
 * How a linter ended: its exit code and everything it wrote.
 */
export interface LinterEnd {
  readonly exitCode: number;
  readonly output: string;
}

/**
 * One run of a linter in the folder the Policy works in.
 */
export interface LinterRun {
  /**
   * The command as it ran, its program as the configuration writes it.
   */
  readonly command: ToolCommand;
  /**
   * How much of its output the agent is shown.
   */
  readonly limits: OutputLimits;
  readonly linter: Linter;
}

/**
 * What one run of a linter objects to.
 */
export interface LintProblem {
  /**
   * How the run ended, which is part of the state the linter objects to (`linterState`).
   * Never its output, which may hold a duration that differs between two runs.
   */
  readonly ending: string;
  /**
   * What the log keeps of it: the whole command and its whole output; none for a run that left no output.
   */
  readonly output: Option.Option<string>;
  /**
   * What the agent reads of it.
   */
  readonly report: string;
  /**
   * Whether the report leaves out some of the output or of the command.
   */
  readonly shortened: boolean;
  /**
   * What it takes to clear it: `fix` what the linter found, make
   * the linter `run`, or `finish` by hand what it had no time for.
   */
  readonly step: 'finish' | 'fix' | 'run';
}

/**
 * The most words of a command a report shows; the log holds the whole of it.
 */
const SHOWN_WORDS = 20;

/**
 * What a linter that did not run leaves undone, as the end of a sentence.
 */
const NOT_LINTED = 'the changed files it takes were not linted';

/**
 * The words of a command as a report shows it, a long one with how many more words it has.
 */
const shownCommand = (words: readonly string[]) => {
  const more = words.length - SHOWN_WORDS;

  if (more <= 0) {
    return commandSpan(Array.join(words, ' '));
  }

  return `${commandSpan(Array.join(Array.take(words, SHOWN_WORDS), ' '))} [${countedNoun(more, 'more argument')} cut]`;
};

/**
 * A linter as a message names it, which is no command to run:
 * its words as the configuration writes them, `{files}` and all.
 */
export const linterName = (linter: Linter) => {
  return shownCommand(Array.map(linter.run, shownName));
};

/**
 * Whether a linter wrote nothing to read.
 */
const isBlank: Predicate.Predicate<string> = Function.flow(String.trim, String.isEmpty);

/**
 * How a linter ends whose program is not installed.
 */
export const MISSING = 'missing';

/**
 * How a linter ends that ran when the time was up.
 */
const UNFINISHED = 'unfinished';

/**
 * What is said of a run: its command with what became of it, then what it wrote, each finding once as the linter's
 * finding shape tells them apart, and shortened. The place where a linter's output becomes what the agent reads.
 */
const saidOf = ({ command, limits, linter }: LinterRun, ending: string, output: string): Pick<LintProblem, 'output' | 'report' | 'shortened'> => {
  const sentence = `${shownCommand(shownWords(command))} ${ending}`;

  if (isBlank(output)) {
    return {
      output: Option.none(),
      report: sentence,
      shortened: false,
    };
  }

  const limited = limitOutput(output, foldFindings(linter.findings), limits);

  return {
    output: Option.some(`$ ${Array.join(shownWords(command), ' ')}\n${output}`),
    report: Array.join([sentence, '', ...limited.lines], '\n'),
    shortened: limited.shortened || command.length > SHOWN_WORDS,
  };
};

/**
 * What a failed linter leaves to do, as the end of the sentence that says it failed.
 */
const failedText = (output: string) => {
  if (isBlank(output)) {
    return ' and wrote nothing.';
  }

  return '. Fix these issues:';
};

/**
 * What a run objects to that did not lint, with what became of
 * it (`was ended by SIGSEGV`) and what it wrote until then.
 */
export const brokenProblem = (run: LinterRun, ending: string, output: string): LintProblem => {
  return {
    ...saidOf(run, `${ending}, so ${NOT_LINTED}.`, output),
    ending,
    step: 'run',
  };
};

/**
 * Whether an exit code other than 0 says that the linter found something, and not that it could not run.
 */
const isFindingsExitCode = ({ findingsExitCodes }: Linter, exitCode: number) => {
  return Option.match(findingsExitCodes, {
    onNone: Function.constTrue,
    onSome: Array.contains(exitCode),
  });
};

/**
 * What a run objects to that ended with an exit code other than 0: the linter's findings, or that it could not run.
 */
export const failedProblem = (run: LinterRun, { exitCode, output }: LinterEnd): LintProblem => {
  if (!isFindingsExitCode(run.linter, exitCode)) {
    return brokenProblem(run, `could not run (exit ${exitCode})`, output);
  }

  return {
    ...saidOf(run, `failed (exit ${exitCode})${failedText(output)}`, output),
    ending: `exit ${exitCode}`,
    step: 'fix',
  };
};

/**
 * What a run objects to that exited with 0 and says that it left files unchecked, with why.
 */
export const uncheckedProblem = (run: LinterRun, why: string, output: string): LintProblem => {
  return {
    ...saidOf(run, `did not check every file: ${why}:`, output),
    ending: 'left files unchecked',
    step: 'run',
  };
};

/**
 * What a run objects to that had no time to end, with the time its linter had: none for one that never started.
 */
export const unfinishedProblem = (run: LinterRun, had: Duration.Duration): LintProblem => {
  if (Duration.isZero(had)) {
    return {
      ...saidOf(run, `${unfinishedText(had)}, so ${NOT_LINTED}.`, ''),
      ending: 'not started',
      step: 'finish',
    };
  }

  return {
    ...saidOf(run, `${unfinishedText(had)}, so the changed files it takes were not all linted.`, ''),
    ending: UNFINISHED,
    step: 'finish',
  };
};

/**
 * Whether the linter with these problems was ended because the time was up.
 */
export const hasTimedOut: Predicate.Predicate<readonly LintProblem[]> = Array.some(({ ending }) => {
  return ending === UNFINISHED;
});

/**
 * Whether all a linter objects to is that it had no time to end.
 */
export const holdsOnlyUnfinished: Predicate.Predicate<readonly LintProblem[]> = Array.every(({ step }) => {
  return step === 'finish';
});

/**
 * What a linter objects to whose program is not installed, which its hint says how to change.
 */
export const missingProblem = (missing: ToolProgramMissing): LintProblem => {
  return {
    ending: MISSING,
    output: Option.none(),
    report: missingProgramText(missing, NOT_LINTED),
    shortened: false,
    step: 'run',
  };
};
