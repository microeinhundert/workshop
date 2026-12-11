import { Effect, Option, Struct } from 'effect';

import { runChecks } from '#src/features/check/lib/check-run.ts';
import type { Check } from '#src/features/check/model/check.ts';
import { configPath } from '#src/features/config/lib/config-discovery.ts';
import { loadConfig, type LoadedConfig, repositoryDescription } from '#src/features/config/lib/config-loading.ts';
import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { CheckConstructor } from '#src/features/config/model/check-constructor.ts';

/**
 * Runs one Check over the repository at the root, as a configuration that places only it and sets nothing else would:
 * the default description of the repository, and the baseline at the root.
 */
export const runCheck = Effect.fn('runCheck')(function* (check: Check, root: string) {
  const description = yield* repositoryDescription({});

  const config: LoadedConfig = {
    baseline: Option.none(),
    checks: [check],
    description,
    entries: [
      {
        id: check.id,
      },
    ],
    files: [],
  };

  return yield* runChecks(config, {
    root,
  });
});

/**
 * How {@link runConfig} finds and runs a configuration.
 */
export interface ConfigRunOptions {
  /**
   * The ids of the Checks to run; every configured one when absent.
   */
  readonly checks?: readonly string[];
  /**
   * The configuration file to load instead of the one at the root, absolute.
   */
  readonly config?: string;
  /**
   * The constructors an entry's `use` may name; the package's own when absent.
   */
  readonly constructors?: readonly CheckConstructor[];
}

/**
 * Finds the configuration of the repository at the root as the command line does, loads it with every configuration
 * it extends and runs its Checks there.
 */
export const runConfig = Effect.fn('runConfig')(function* (root: string, options: ConfigRunOptions = {}) {
  const file = yield* configPath({
    config: Option.fromUndefinedOr(options.config),
    root: Option.some(root),
  });

  const config = yield* loadConfig(options.constructors ?? BUILT_IN_CONSTRUCTORS, file);

  return yield* runChecks(
    config,
    Struct.assign(Struct.pick(options, ['checks']), {
      root,
    }),
  );
});
