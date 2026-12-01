import { Array, Option, pipe, Predicate, String } from 'effect';

/**
 * The message of a lint run that the `effect-tsgo` wrapper did not start.
 */
export const WRAPPER_MISSING_MESSAGE = 'The lint configuration needs the `effecttsgo` plugin, which only the effect-tsgo wrapper loads. Lint with `npm run lint` or `npx effect-tsgo --tsrs-lint vp lint` instead of a bare `vp lint` or `oxlint`.';

/**
 * The message of a lint run from the repository root, whose configuration holds no lint rules.
 */
export const ROOT_LINT_MESSAGE =
  "The repository root has no lint configuration, so a lint run from it applies none of a package's rules and passes whatever it lints. Lint a package's files from the package, with paths relative to it: `npm run -s lint --prefix <package folder> -- <files>` from anywhere, or `npx effect-tsgo --tsrs-lint vp lint <files>` in the package folder.";

/**
 * Whether a command line runs the Oxlint executable, which reads the lint configuration: `vp lint` and `oxlint` both
 * start `node_modules/oxlint/bin/oxlint`, where `vp test` and `tsc` load the same configuration file without linting.
 */
const runsOxlint = (argv: readonly string[]): boolean => {
  return pipe(
    Array.get(argv, 1),
    Option.exists((script) => {
      return pipe(script, String.replaceAll('\\', '/'), String.endsWith('oxlint/bin/oxlint'));
    }),
  );
};

/**
 * The message that tells a lint run to go through the `effect-tsgo` wrapper, when the process runs Oxlint without the
 * `EFFECT_TSGO_OXLINT_BINDING` variable the wrapper sets for the Oxlint it starts; `none` for every other process, which
 * does not load the plugin.
 */
export const wrapperMissing = (argv: readonly string[], binding: string | undefined): Option.Option<string> => {
  if (Predicate.isNotUndefined(binding) || !runsOxlint(argv)) {
    return Option.none();
  }

  return Option.some(WRAPPER_MISSING_MESSAGE);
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
