import { assert, describe, it } from '@effect/vitest';
import type { VersionSource } from '@microeinhundert/updates';
import { Array, ConfigProvider, Effect, Function, Option, Record, String, Struct } from 'effect';

import { versionSourcesOfBuild, versionSourcesOfLauncher } from '#src/app/lib/version-sources-setting.ts';

/**
 * Variables of an environment, or of a build, by their names.
 */
type Variables = { readonly [Name in string]: string };

/**
 * A public key of 32 bytes that are all 1, as the setting holds it.
 */
const KEY = 'AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=';

/**
 * A public key of 32 bytes that are all 2: the spare one.
 */
const SPARE_KEY = 'AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI=';

/**
 * The variables of a build that knows where the Stage and its own newer Versions are downloaded from.
 */
const VARIABLES = {
  PERIHELION_LAUNCHER_VERSIONS: 'https://launcher.test/versions.json',
  PERIHELION_STAGE_VERSIONS: 'https://stage.test/versions.json',
  PERIHELION_VERSION_KEYS: `${KEY},${SPARE_KEY}`,
};

/**
 * The variables of a developer who downloads both from elsewhere, with a key of bytes that are all 3.
 */
const OTHER_VARIABLES = {
  PERIHELION_LAUNCHER_VERSIONS: 'https://other.test/launcher.json',
  PERIHELION_STAGE_VERSIONS: 'https://other.test/stage.json',
  PERIHELION_VERSION_KEYS: 'AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM=',
};

/**
 * Runs with these variables as the whole environment.
 */
const inEnvironment = (variables: Variables) => {
  return Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(variables));
};

/**
 * The address of a source, and the first byte of each of its keys.
 */
const placeOf = ({ list, publicKeys }: VersionSource) => {
  return {
    keys: Array.map(publicKeys, ([first]) => {
      return first;
    }),
    list: list.href,
  };
};

/**
 * Where a Launcher downloads from, none where it does not know, with the developer's variables around it.
 */
const sourcesOf = Effect.fnUntraced(function* (built: Variables, isPackaged: boolean) {
  const sources = yield* versionSourcesOfLauncher(built, isPackaged);

  return Option.map(sources, Record.map(placeOf));
}, inEnvironment(OTHER_VARIABLES));

describe('the setting of where Versions are downloaded from', () => {
  it.effect('is written into a build with every variable, the spare key included', () => {
    return Effect.gen(function* () {
      const built = yield* versionSourcesOfBuild;

      assert.deepStrictEqual(built, VARIABLES);
    }).pipe(inEnvironment(VARIABLES));
  });

  it.effect.each([
    {
      name: 'set',
      variables: {},
    },
    {
      name: 'more than empty',
      variables: Record.map(VARIABLES, Function.constant('')),
    },
  ])('leaves a build empty where no variable is $name', ({ variables }) => {
    return Effect.gen(function* () {
      const built = yield* versionSourcesOfBuild;

      assert.deepStrictEqual(built, {});
    }).pipe(inEnvironment(variables));
  });

  it.effect.each([
    {
      changed: {
        PERIHELION_LAUNCHER_VERSIONS: '',
      },
      name: 'no address of its own list, so that no newer Launcher would ever reach it',
    },
    {
      changed: {
        PERIHELION_STAGE_VERSIONS: '',
      },
      name: 'no address of the list of the Stage',
    },
    {
      changed: {
        PERIHELION_VERSION_KEYS: '',
      },
      name: 'no key',
    },
    {
      changed: {
        PERIHELION_LAUNCHER_VERSIONS: '',
        PERIHELION_STAGE_VERSIONS: '',
      },
      name: 'keys alone',
    },
    {
      changed: {
        PERIHELION_LAUNCHER_VERSIONS: VARIABLES.PERIHELION_STAGE_VERSIONS,
      },
      name: 'one list for both, which names one product',
    },
    {
      changed: {
        PERIHELION_VERSION_KEYS: `${KEY},AQID`,
      },
      name: 'a spare key that is too short',
    },
    {
      changed: {
        PERIHELION_VERSION_KEYS: `${KEY},${KEY}`,
      },
      name: 'the same key twice, which leaves no spare one',
    },
    {
      changed: {
        PERIHELION_VERSION_KEYS: `${KEY},`,
      },
      name: 'a comma after the last key',
    },
    {
      changed: {
        PERIHELION_LAUNCHER_VERSIONS: 'http://launcher.test/versions.json',
      },
      name: 'an address anybody on the way could answer for',
    },
    {
      changed: {
        PERIHELION_STAGE_VERSIONS: 'no address',
      },
      name: 'an address that is none',
    },
  ])('stops a build with $name', ({ changed }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(versionSourcesOfBuild);

      assert.strictEqual(failure._tag, 'ConfigError');
    }).pipe(inEnvironment(Struct.assign(VARIABLES, changed)));
  });

  it.effect.each([
    {
      name: 'alone',
      variables: {
        PERIHELION_STAGE_KEY: KEY,
        PERIHELION_STAGE_RELEASES: 'https://stage.test/releases.json',
      },
    },
    {
      name: 'beside the ones that took its place',
      variables: Struct.assign(VARIABLES, {
        PERIHELION_STAGE_KEY: KEY,
      }),
    },
  ])('stops a build with a variable that is no longer read, $name, and names the ones to set', ({ variables }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(versionSourcesOfBuild);

      const unnamed = Array.filter(['PERIHELION_STAGE_KEY', 'PERIHELION_LAUNCHER_VERSIONS', 'PERIHELION_STAGE_VERSIONS', 'PERIHELION_VERSION_KEYS'], (name) => {
        return !String.includes(failure.message, name);
      });

      assert.strictEqual(failure._tag, 'VariablesRetired');
      assert.deepStrictEqual(unnamed, []);
    }).pipe(inEnvironment(variables));
  });

  it.effect('takes a variable that is no longer read and is empty as not set', () => {
    return Effect.gen(function* () {
      const built = yield* versionSourcesOfBuild;

      assert.deepStrictEqual(built, {});
    }).pipe(
      inEnvironment({
        PERIHELION_STAGE_KEY: '',
      }),
    );
  });

  it.effect('comes from the environment in a Launcher that is not packaged', () => {
    return Effect.gen(function* () {
      const sources = yield* sourcesOf(VARIABLES, false);

      assert.deepStrictEqual(
        sources,
        Option.some({
          launcher: {
            keys: [3],
            list: 'https://other.test/launcher.json',
          },
          stage: {
            keys: [3],
            list: 'https://other.test/stage.json',
          },
        }),
      );
    });
  });

  it.effect('is never made of the environment and of the build together', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(versionSourcesOfLauncher(VARIABLES, false));

      assert.strictEqual(failure._tag, 'ConfigError');
    }).pipe(
      inEnvironment({
        PERIHELION_STAGE_VERSIONS: 'https://other.test/stage.json',
      }),
    );
  });

  it.effect('comes from the build in one that is not packaged where the environment has none', () => {
    return Effect.gen(function* () {
      const sources = yield* versionSourcesOfLauncher(VARIABLES, false);

      assert.deepStrictEqual(
        Option.map(sources, ({ stage }) => {
          return stage.list.href;
        }),
        Option.some('https://stage.test/versions.json'),
      );
    }).pipe(inEnvironment({}));
  });

  it.effect('comes from the build alone in a packaged one, with the same keys for both lists', () => {
    return Effect.gen(function* () {
      const sources = yield* sourcesOf(VARIABLES, true);

      assert.deepStrictEqual(
        sources,
        Option.some({
          launcher: {
            keys: [1, 2],
            list: 'https://launcher.test/versions.json',
          },
          stage: {
            keys: [1, 2],
            list: 'https://stage.test/versions.json',
          },
        }),
      );
    });
  });

  it.effect('is missing in a packaged one whose build carries none', () => {
    return Effect.gen(function* () {
      const sources = yield* sourcesOf({}, true);

      assert.deepStrictEqual(sources, Option.none());
    });
  });
});
