import { Array, Effect, Function, Option, Path, pipe, String } from 'effect';

import { allowFilePath } from '#src/features/config/lib/policy-override.ts';

/**
 * The prefixes that make a path relative to the configuration file that declares it.
 */
const CONFIG_RELATIVE_PREFIXES = ['./', '../'];

/**
 * The prefix that names a file in the home folder.
 */
const HOME_PREFIX = '~/';

/**
 * Whether a path starts with `./` or `../`, so it is relative to the folder of the configuration file that declares it.
 */
export const isConfigRelative = (file: string): boolean => {
  return Array.some(CONFIG_RELATIVE_PREFIXES, (prefix) => {
    return pipe(file, String.startsWith(prefix));
  });
};

/**
 * Where a declared path starts from: the folder of the configuration file that declares it (none for a rule built
 * alone), and the folder a path with no rule of its own starts from, which also stands in for a missing configuration
 * folder.
 */
export interface PathBase {
  readonly configFolder: Option.Option<string>;
  readonly fallback: string;
}

/**
 * The absolute path a configuration declares: one that starts with `./` or `../` resolves against the folder of the
 * configuration file that declares it (a central configuration's own folder, not the local one's), `~/` names the home
 * folder, an absolute path stays, and any other resolves against the fallback folder.
 */
export const declaredPath = Effect.fnUntraced(function* (file: string, base: PathBase) {
  const path = yield* Path.Path;

  if (pipe(file, String.startsWith(HOME_PREFIX))) {
    return yield* allowFilePath(file);
  }

  if (isConfigRelative(file)) {
    return path.resolve(Option.getOrElse(base.configFolder, Function.constant(base.fallback)), file);
  }

  return path.resolve(base.fallback, file);
});
