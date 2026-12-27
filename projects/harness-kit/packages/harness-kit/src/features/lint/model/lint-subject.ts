import { Array, Struct } from 'effect';

import { type LintProblem, MISSING } from '#src/features/lint/model/lint-problem.ts';
import type { Linter } from '#src/features/lint/model/linter.ts';
import { DIFF_BASE_PLACEHOLDER } from '#src/features/scoped-check/model/scoped-check-options.ts';
import { fillPlaceholder } from '#src/shared/model/placeholder.ts';

/**
 * What a linter runs on.
 */
export interface LintSubject {
  /**
   * The commit `{diff_base}` stands for.
   */
  readonly commit: string;
  /**
   * The changed files its result hangs on, each as what tells it from every other state of it: its name and what it
   * holds.
   */
  readonly files: readonly string[];
  readonly linter: Linter;
  readonly root: string;
}

/**
 * The folder a linter runs in and its command as written, with the diff base it names.
 */
const linterPlace = ({ commit, linter, root }: LintSubject) => {
  return [root, ...Array.map(linter.run, fillPlaceholder(DIFF_BASE_PLACEHOLDER, commit))];
};

/**
 * What a linter runs on, as one text that changes whenever its result may: the folder, its command and the changed
 * files its result hangs on.
 */
export const lintedSubject = (subject: LintSubject) => {
  return Array.join([...linterPlace(subject), ...subject.files], '\u0000');
};

/**
 * The state a linter objects to, as one text: what it ran on and how its runs ended, never what it wrote. A missing
 * program is one state whatever changed.
 */
export const linterState = (subject: LintSubject, problems: readonly LintProblem[]) => {
  const endings = Array.map(problems, Struct.get('ending'));

  return Array.join([...linterPlace(subject), ...(Array.contains(endings, MISSING) ? [] : subject.files), ...endings], '\u0000');
};
