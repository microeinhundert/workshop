import { resolveDeclaredPath } from '@microeinhundert/kit-foundation';
import { Effect, type Option, Path } from 'effect';

/**
 * Where the paths of an entry's options start from: the repository root, and the folder of the configuration file that
 * writes the entry (none for a Check built alone).
 */
export interface OptionsBase {
  readonly configFolder: Option.Option<string>;
  readonly root: string;
}

/**
 * A path an entry's options name: absolute, to read it, and relative to the repository root, to match it with the
 * tracked paths and to name it in a Violation.
 */
export interface DeclaredFile {
  readonly absolute: string;
  readonly relative: string;
}

/**
 * Where a path an entry's options name lies, resolved as the kits resolve a declared path (`resolveDeclaredPath`): one
 * that starts with `./` or `../` from the folder of the configuration file that writes the entry (the repository root
 * for a Check built alone), an absolute one as it is, and any other from the repository root.
 */
export const declaredFile = Effect.fnUntraced(function* (base: OptionsBase, file: string) {
  const path = yield* Path.Path;

  const absolute = yield* resolveDeclaredPath(file, {
    configFolder: base.configFolder,
    fallback: base.root,
  });

  const declared: DeclaredFile = {
    absolute,
    relative: path.relative(base.root, absolute),
  };

  return declared;
});
