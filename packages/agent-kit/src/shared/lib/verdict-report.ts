import { Array } from 'effect';

/**
 * The report of a command on standard output: one line where it passed, otherwise the refusal with every reason on a
 * line of its own.
 */
export const verdictReport = (command: string, reasons: readonly string[]) => {
  if (Array.isReadonlyArrayEmpty(reasons)) {
    return `${command}: passed`;
  }

  return Array.join(
    [
      `${command}: refused`,
      ...Array.map(reasons, (reason) => {
        return `- ${reason}`;
      }),
    ],
    '\n',
  );
};
