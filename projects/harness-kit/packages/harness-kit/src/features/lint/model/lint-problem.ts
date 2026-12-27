import { Array, Function, Option, type Predicate, String, Struct } from 'effect';

import { foldFindings } from '#src/features/lint/model/finding-folding.ts';
import type { Linter } from '#src/features/lint/model/linter.ts';
import { missingProgramText } from '#src/features/project-tool/model/missing-program.ts';
import type { ToolProgramMissing } from '#src/features/project-tool/model/project-tool-failures.ts';
import type { ToolCommand } from '#src/features/project-tool/model/project-tool.ts';
import { limitOutput, type OutputLimits } from '#src/features/scoped-check/model/output-limit.ts';
import { countedNoun } from '#src/shared/model/counted-noun.ts';
import { commandSpan, shellProgram, shellWord, shownName } from '#src/shared/model/printed-text.ts';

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
   * How the run ended, which is part of the state the linter objects to (`linterState`). Never its output, which may
   * hold a duration that differs between two runs.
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
   * What it takes to clear it: `fix` what the linter found, or make the linter `run`.
   */
  readonly step: 'fix' | 'run';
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
 * The words of a command as a shell takes them, one with a character that would not arrive as a sentence shows it.
 */
const shownWords = (command: ToolCommand) => {
  return Array.map(command, (word, index) => {
    return Option.getOrElse(index === 0 ? shellProgram(word) : shellWord(word), () => {
      return shownName(word);
    });
  });
};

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
 * A linter as a message names it, which is no command to run: its words as the configuration writes them, `{files}` and
 * all.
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
const MISSING = 'missing';

/**
 * What a linter ran on.
 */
interface LintSubject {
  /**
   * The files it took, each as what tells it from every other state of it: its name and what it holds.
   */
  readonly files: readonly string[];
  readonly linter: Linter;
  readonly root: string;
}

/**
 * The state a linter objects to in the folder it ran in: its command as written, the files it took and how its runs
 * ended. A missing program is one state whatever changed.
 */
export const linterState = ({ files, linter, root }: LintSubject, problems: readonly LintProblem[]) => {
  const endings = Array.map(problems, Struct.get('ending'));

  return Array.join([root, ...linter.run, ...(Array.contains(endings, MISSING) ? [] : files), ...endings], '\u0000');
};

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
 * What a run objects to that ended with an exit code other than 0: the linter's findings.
 */
export const failedProblem = (run: LinterRun, { exitCode, output }: LinterEnd): LintProblem => {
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
 * What a run objects to that gave no exit code, with what became of it (`was ended by SIGSEGV`) and what it wrote until
 * then.
 */
export const brokenProblem = (run: LinterRun, ending: string, output: string): LintProblem => {
  return {
    ...saidOf(run, `${ending}, so ${NOT_LINTED}.`, output),
    ending,
    step: 'run',
  };
};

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
