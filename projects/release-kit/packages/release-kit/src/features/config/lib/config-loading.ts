import { type ConfigFailure, configPathIn, invalidConfig } from '@microeinhundert/kit-foundation';
import { Array, Effect, Option, Path } from 'effect';

import { configModule } from '#src/features/config/api/config-module.ts';
import { ReleaseConfigBroken } from '#src/features/config/model/config-failures.ts';
import { configProblems } from '#src/features/config/model/config-references.ts';
import type { ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { RELEASE_KIT_TOOL } from '#src/features/config/model/release-kit-tool.ts';

/**
 * A loaded release configuration and the absolute path of the file it came from.
 */
export interface LoadedConfig {
  readonly config: ReleaseConfig;
  readonly file: string;
}

/**
 * kit-foundation's failure of a configuration as release-kit's, which the command line prints with its fix.
 */
const configBroken = (reason: ConfigFailure) => {
  return ReleaseConfigBroken.make({
    reason,
  });
};

/**
 * The release configuration at the path `--config` names: the file must exist, load, decode as a release configuration
 * and have references that hold (`configProblems`); each failure (`ReleaseConfigBroken`) names the field and its fix.
 * There is no discovery: the thin workflow passes the path.
 */
export const loadReleaseConfig = Effect.fn('loadReleaseConfig')(function* (flag: string) {
  const path = yield* Path.Path;
  const file = yield* configPathIn(RELEASE_KIT_TOOL, path.resolve('.'), Option.some(flag));

  const configFile = {
    files: [file],
    path: file,
  };

  const config = yield* configModule(configFile);
  const problems = configProblems(config);

  if (Array.isReadonlyArrayNonEmpty(problems)) {
    return yield* invalidConfig(RELEASE_KIT_TOOL, configFile, Array.join(problems, '; '));
  }

  const loaded: LoadedConfig = {
    config,
    file,
  };

  return loaded;
}, Effect.mapError(configBroken));
