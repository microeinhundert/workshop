import { Array, Option, pipe, String } from 'effect';

/**
 * The message of a format run from the repository root that names no path.
 */
export const ROOT_FORMAT_MESSAGE =
  'A format run from the repository root without paths would rewrite every file of the workspace, the files other agents are working on included. Name the files to format, with paths from the root: `npx vp fmt <files>` (`npx vp fmt .` for all of them), or `npm run fmt` for the formatting CI checks.';

/**
 * Whether a command line runs the oxfmt executable, which `vp fmt` starts.
 */
const runsOxfmt = (argv: readonly string[]): boolean => {
  return pipe(
    Array.get(argv, 1),
    Option.exists((script) => {
      return pipe(script, String.replaceAll('\\', '/'), String.endsWith('oxfmt/bin/oxfmt'));
    }),
  );
};

/**
 * Whether an argument of the command line is a path, not an option.
 */
const isPath = (argument: string): boolean => {
  return !pipe(argument, String.startsWith('-'));
};

/**
 * The message that stops a format run, when the process runs oxfmt from the root with no path; `none` for a run that
 * names its files, a package's own `fmt` script (which runs in the package folder) and every other process.
 */
export const rootFormatRefusal = (argv: readonly string[], cwd: string, root: string): Option.Option<string> => {
  if (!runsOxfmt(argv) || cwd !== root || Array.some(Array.drop(argv, 2), isPath)) {
    return Option.none();
  }

  return Option.some(ROOT_FORMAT_MESSAGE);
};
