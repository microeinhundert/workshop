import { Option, Predicate } from 'effect';

import { runsOxlint } from './tool-executables.ts';

/**
 * The message of a lint run that the `effect-tsgo` wrapper did not start.
 */
export const WRAPPER_MISSING_MESSAGE = 'The lint configuration needs the `effecttsgo` plugin, which only the effect-tsgo wrapper loads. Lint with `npm run lint` or `npx effect-tsgo --tsrs-lint vp lint` instead of a bare `vp lint` or `oxlint`.';

/**
 * The message that tells a lint run to go through the `effect-tsgo` wrapper, when the process runs Oxlint without the
 * `EFFECT_TSGO_OXLINT_BINDING` variable the wrapper sets for the Oxlint it starts; `none` for every other process,
 * which does not load the plugin.
 */
export const wrapperMissing = (argv: readonly string[], binding: string | undefined): Option.Option<string> => {
  if (Predicate.isNotUndefined(binding) || !runsOxlint(argv)) {
    return Option.none();
  }

  return Option.some(WRAPPER_MISSING_MESSAGE);
};
