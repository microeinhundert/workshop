import { Option } from 'effect';

import { wrapperMissing } from '../shared/lib/effect-tsgo-wrapper.ts';

/**
 * Stops a lint run that did not start through the `effect-tsgo` wrapper, with a message naming the commands that do. A
 * bare `vp lint` would stop with `Unknown plugin: 'effecttsgo'`, which names no fix. The configuration is evaluated
 * before Oxlint runs and outside any Effect, from the process's own command line and environment, so this reads
 * `process` and throws, which `vite.config.ts` exempts for this file.
 */
export const checkWrapper = (): void => {
  const missing = wrapperMissing(process.argv, process.env.EFFECT_TSGO_OXLINT_BINDING);

  if (Option.isSome(missing)) {
    throw new Error(missing.value);
  }
};
