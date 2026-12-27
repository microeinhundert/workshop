import { Option } from 'effect';

import { wrapperMissing } from '../features/lint-runs/lib/effect-tsgo-wrapper.ts';
import { rootFormatRefusal, rootLintRefusal } from '../features/lint-runs/lib/root-runs.ts';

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

/**
 * Stops a lint run from the repository root, whose configuration (`vite.config.ts` there) holds the format settings
 * only and calls this: Oxlint would otherwise lint a package's files without the package's rules and pass them
 * silently. Like {@link checkWrapper}, it runs while the configuration is evaluated, so it reads `process` and throws.
 */
export const refuseRootLint = (): void => {
  const refusal = rootLintRefusal(process.argv);

  if (Option.isSome(refusal)) {
    throw new Error(refusal.value);
  }
};

/**
 * Stops a format run from the repository root that names no path: oxfmt would rewrite every file of the workspace, the
 * files other agents are editing included. `root` is the folder of the configuration that calls this. Like
 * {@link checkWrapper}, it runs while the configuration is evaluated, so it reads `process` and throws.
 */
export const refuseRootFormat = (root: string): void => {
  const refusal = rootFormatRefusal(process.argv, process.cwd(), root);

  if (Option.isSome(refusal)) {
    throw new Error(refusal.value);
  }
};
