import { Array, Config, Effect, Option, Path } from 'effect';

/**
 * The separator of `PATH` entries on the systems the kit supports (macOS and Linux).
 */
const PATH_SEPARATOR = ':';

/**
 * The `node_modules/.bin` folder of the package's folder and of each folder above it, the nearest first.
 */
const binFolders = (path: Path.Path, packageRoot: string): readonly string[] => {
  const parent = path.dirname(packageRoot);

  return Array.prepend(parent === packageRoot ? [] : binFolders(path, parent), path.join(packageRoot, 'node_modules', '.bin'));
};

/**
 * The environment of the `vp pack` step: `PATH` with the bin folders of the package and of the folders above it in front,
 * as `npm run` sets it, so that `vp` resolves where the build runs by `node tooling/pack/build-if-stale.ts` or
 * `node tooling/pack/build.ts` and not under `npm run`.
 */
export const packEnvironment = Effect.fn('packEnvironment')(function* (packageRoot: string) {
  const path = yield* Path.Path;
  const inherited = yield* Config.String('PATH').pipe(Config.option);

  return {
    PATH: Array.join(Array.appendAll(binFolders(path, packageRoot), Option.toArray(inherited)), PATH_SEPARATOR),
  };
});
