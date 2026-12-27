import { Array, Option, pipe, String } from 'effect';

/**
 * Whether a command line runs the executable at the end of a path, on a file system of either separator.
 */
const runsExecutable = (argv: readonly string[], executable: string): boolean => {
  return pipe(
    Array.get(argv, 1),
    Option.exists((script) => {
      return pipe(script, String.replaceAll('\\', '/'), String.endsWith(executable));
    }),
  );
};

/**
 * Whether a command line runs the Oxlint executable, which reads the lint configuration: `vp lint` and `oxlint` both
 * start `node_modules/oxlint/bin/oxlint`, where `vp test` and `tsc` load the same configuration file without linting.
 */
export const runsOxlint = (argv: readonly string[]): boolean => {
  return runsExecutable(argv, 'oxlint/bin/oxlint');
};

/**
 * Whether a command line runs the oxfmt executable, which `vp fmt` starts.
 */
export const runsOxfmt = (argv: readonly string[]): boolean => {
  return runsExecutable(argv, 'oxfmt/bin/oxfmt');
};
