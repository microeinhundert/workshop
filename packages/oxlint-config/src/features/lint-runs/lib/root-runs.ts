import { Array, Option, pipe, String } from 'effect';

import { runsOxfmt, runsOxlint } from './tool-executables.ts';

/**
 * The message of a lint run from the repository root, whose configuration holds no lint rules.
 */
export const ROOT_LINT_MESSAGE =
  "The repository root has no lint configuration, so a lint run from it applies none of a package's rules and passes whatever it lints. Lint a package's files from the package, with paths relative to it: `npm run -s lint --prefix <package folder> -- <files>` from anywhere, or `npx effect-tsgo --tsrs-lint vp lint <files>` in the package folder.";

/**
 * The message of a format run from the repository root that names no path.
 */
export const ROOT_FORMAT_MESSAGE =
  'A format run from the repository root without paths would rewrite every file of the workspace, the files other agents are working on included. Name the files to format, with paths from the root: `npx vp fmt <files>` (`npx vp fmt .` for all of them), or `npm run fmt` for the formatting CI checks.';

/**
 * Whether an argument of the command line is a path, not an option.
 */
const isPath = (argument: string): boolean => {
  return !pipe(argument, String.startsWith('-'));
};

/**
 * The message that stops a lint run from the repository root, when the process runs Oxlint; `none` for every other
 * process, such as `vp fmt`, which reads the root configuration for its format settings.
 */
export const rootLintRefusal = (argv: readonly string[]): Option.Option<string> => {
  if (!runsOxlint(argv)) {
    return Option.none();
  }

  return Option.some(ROOT_LINT_MESSAGE);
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
