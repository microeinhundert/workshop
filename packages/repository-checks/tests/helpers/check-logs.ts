import { Array, String } from 'effect';

/**
 * A failed task as a log of the root check shows it: its name
 * in Turborepo, its package's folder and the lines it wrote.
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
 * The end of `npm run check` where these tasks failed, as Turborepo prints it with `--output-logs=errors-only`.
 */
export const checkLog = (tasks: readonly LoggedTask[]) => {
  const written = Array.flatMap(tasks, ({ folder, lines, task }) => {
    const lead = String.replace(task, '#', ':');

    return [
      ...Array.map(lines, (line) => {
        return `${lead}: ${line}`;
      }),
      `${task}:  ERROR  command (${folder}) /usr/local/bin/npm run test exited (1)`,
    ];
  });

  const names = Array.map(tasks, ({ task }) => {
    return task;
  });

  return Array.join([...written, '', ' Tasks:    7 successful, 9 total', `Failed:    ${Array.join(names, ', ')}`, ''], '\n');
};
