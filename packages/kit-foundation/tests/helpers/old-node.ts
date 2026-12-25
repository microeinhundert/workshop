import { inject } from '@effect/vitest';
import { Array, Config, Effect, FileSystem, Function, Option, Path, pipe, Result, SemVer, String } from 'effect';

/**
 * The oldest major version of Node.js the kits run on.
 */
const SUPPORTED_MAJOR = 26;

/**
 * The oldest major version of Node.js the kit launcher is held to answer on: an older one may not know what the
 * launcher and the stand-ins are written in (a top-level `await`, `node:` imports), and would end with a syntax error.
 */
const LAUNCHER_MAJOR = 16;

/**
 * A folder that holds one folder per installed Node.js, named after its version, and where the executable lies in it.
 */
interface NodeInstalls {
  readonly executable: readonly string[];
  readonly folder: string;
}

/**
 * An installed Node.js, its version read, so that versions can be compared.
 */
interface VersionedNode {
  readonly executable: string;
  readonly version: SemVer.SemVer;
}

/**
 * An installed Node.js: its executable and its version, as `process.versions.node` gives it.
 */
export interface InstalledNode {
  readonly executable: string;
  readonly version: string;
}

/**
 * The versions of Node.js one folder of installs holds, none where there is no such folder. A folder that is not named
 * after a version, which nvm writes with a leading `v`, is passed over.
 */
const installedIn = Effect.fnUntraced(function* (installs: NodeInstalls) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fileSystem.readDirectory(installs.folder).pipe(Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeed<readonly string[]>([]))));

  const nodes = Array.filterMap(names, (name) => {
    return Result.map(SemVer.parse(String.replace(name, /^v/u, '')), (version): VersionedNode => {
      return {
        executable: path.join(installs.folder, name, ...installs.executable),
        version,
      };
    });
  });

  return yield* Effect.filter(
    nodes,
    ({ executable }) => {
      return fileSystem.exists(executable);
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * The oldest of the given Node.js that is too old for the kits and that the kit launcher still answers on.
 */
const oldestRefused = (nodes: readonly VersionedNode[]) => {
  return pipe(
    nodes,
    Array.filter(({ version }) => {
      return version.major >= LAUNCHER_MAJOR && version.major < SUPPORTED_MAJOR;
    }),
    Array.sortWith(({ version }) => {
      return version;
    }, SemVer.Order),
    Array.head,
    Option.map(({ executable, version }): InstalledNode => {
      return {
        executable,
        version: SemVer.format(version),
      };
    }),
  );
};

/**
 * The oldest Node.js this machine has that the kit launcher refuses ({@link oldestRefused}), `null` where it has none:
 * nvm's versions in the home folder, as a developer's machine holds them, and the tool cache of a GitHub-hosted Linux
 * runner.
 */
export const probeOldNode = Effect.gen(function* () {
  const path = yield* Path.Path;
  const home = yield* Config.String('HOME');

  const found = yield* Effect.forEach(
    [
      {
        executable: ['bin', 'node'],
        folder: path.join(home, '.nvm', 'versions', 'node'),
      },
      {
        executable: ['x64', 'bin', 'node'],
        folder: '/opt/hostedtoolcache/node',
      },
    ],
    installedIn,
    {
      concurrency: 1,
    },
  );

  return Option.getOrNull(oldestRefused(Array.flatten(found)));
});

/**
 * The Node.js too old for the kits that the global setup `old-node-probe.ts` found before the suites loaded; none where
 * the machine has none. A test that needs it skips with `it.effect.skipIf(Option.isNone(oldNode()))`.
 */
export const oldNode = () => {
  return Option.fromNullishOr(inject('oldNode'));
};
