import { Array } from 'effect';

/**
 * A failed task as a log of the root check shows it: the runner's
 * name for it, its package's folder and the lines it wrote.
 */
interface LoggedTask {
  readonly folder: string;
  readonly lines: readonly string[];
  readonly task: string;
}

/**
 * The colour Vitest gives a word, which a log keeps.
 */
export const red = (text: string) => {
  return `\u001B[31m${text}\u001B[39m`;
};

/**
 * What Vitest writes over the errors of so many failed tests.
 */
export const failedTests = (count: number) => {
  return red(`⎯⎯⎯⎯⎯⎯⎯ Failed Tests ${count} ⎯⎯⎯⎯⎯⎯⎯`);
};

/**
 * The log of `npm run check` where these tasks failed after one that passed: what each wrote under
 * its heading, as `vp run --log grouped` prints it, and the failed lines of `vp run --last-details`.
 */
export const checkLog = (tasks: readonly LoggedTask[]) => {
  const written = Array.flatMap(tasks, ({ folder, lines, task }) => {
    return [`[${task}] ~/${folder}$ vp test`, `── [${task}] ──`, ...lines, ''];
  });

  const failed = Array.map(tasks, ({ folder, task }, index) => {
    return `  [${index + 2}] ${task}: ~/${folder}$ vp test ✗ (exit code: 1)`;
  });

  return Array.join(['[@house/first#fmt:check] ~/packages/first$ vp fmt --check', '── [@house/first#fmt:check] ──', 'All matched files use the correct format.', '', ...written, '---', 'vp run: 0/9 cache hit (0%), 7/9 successful.', ...failed, ''], '\n');
};
