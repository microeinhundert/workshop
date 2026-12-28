import { assert, describe, it } from '@effect/vitest';
import { Array, ConfigProvider, Effect, Option } from 'effect';

import { stageSourceOfBuild, stageSourceOfLauncher } from '#src/app/lib/stage-source-setting.ts';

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
 * The variables of a build that knows where the Stage is downloaded from.
 */
const VARIABLES = {
  PERIHELION_STAGE_VERSIONS: 'https://stage.test/versions.json',
  PERIHELION_VERSION_KEYS: `${KEY},${SPARE_KEY}`,
};

/**
 * The variables of a developer who downloads it from elsewhere, with a key of bytes that are all 3.
 */
const OTHER_VARIABLES = {
  PERIHELION_STAGE_VERSIONS: 'https://other.test/versions.json',
  PERIHELION_VERSION_KEYS: 'AwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwM=',
};

/**
 * Runs with these variables as the whole environment.
 */
const inEnvironment = (variables: Variables) => {
  return Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(variables));
};

/**
 * The address and the first byte of each key a Launcher downloads with, none where it has none, with the developer's
 * variables around it.
 */
const sourceOf = Effect.fnUntraced(function* (built: Variables, isPackaged: boolean) {
  const source = yield* stageSourceOfLauncher(built, isPackaged);

  return Option.map(source, ({ list, publicKeys }) => {
    return {
      keys: Array.map(publicKeys, ([first]) => {
        return first;
      }),
      list: list.href,
    };
  });
}, inEnvironment(OTHER_VARIABLES));

describe('the setting of where the Stage is downloaded from', () => {
  it.effect('is written into a build with both variables, the spare key included', () => {
    return Effect.gen(function* () {
      const built = yield* stageSourceOfBuild;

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
      variables: {
        PERIHELION_STAGE_VERSIONS: '',
        PERIHELION_VERSION_KEYS: '',
      },
    },
  ])('leaves a build empty where neither variable is $name', ({ variables }) => {
    return Effect.gen(function* () {
      const built = yield* stageSourceOfBuild;

      assert.deepStrictEqual(built, {});
    }).pipe(inEnvironment(variables));
  });

  it.effect.each([
    {
      name: 'keys alone',
      variables: {
        PERIHELION_VERSION_KEYS: KEY,
      },
    },
    {
      name: 'keys beside an empty address',
      variables: {
        PERIHELION_STAGE_VERSIONS: '',
        PERIHELION_VERSION_KEYS: KEY,
      },
    },
    {
      name: 'an address beside empty keys',
      variables: {
        PERIHELION_STAGE_VERSIONS: 'https://stage.test/versions.json',
        PERIHELION_VERSION_KEYS: '',
      },
    },
    {
      name: 'a spare key that is too short',
      variables: {
        PERIHELION_STAGE_VERSIONS: 'https://stage.test/versions.json',
        PERIHELION_VERSION_KEYS: `${KEY},AQID`,
      },
    },
    {
      name: 'the same key twice, which leaves no spare one',
      variables: {
        PERIHELION_STAGE_VERSIONS: 'https://stage.test/versions.json',
        PERIHELION_VERSION_KEYS: `${KEY},${KEY}`,
      },
    },
    {
      name: 'a comma after the last key',
      variables: {
        PERIHELION_STAGE_VERSIONS: 'https://stage.test/versions.json',
        PERIHELION_VERSION_KEYS: `${KEY},`,
      },
    },
    {
      name: 'an address alone',
      variables: {
        PERIHELION_STAGE_VERSIONS: 'https://stage.test/versions.json',
      },
    },
    {
      name: 'an address that is none',
      variables: {
        PERIHELION_STAGE_VERSIONS: 'no address',
        PERIHELION_VERSION_KEYS: KEY,
      },
    },
  ])('stops a build with $name', ({ variables }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(stageSourceOfBuild);

      assert.strictEqual(failure._tag, 'ConfigError');
    }).pipe(inEnvironment(variables));
  });

  it.effect('comes from the environment in a Launcher that is not packaged', () => {
    return Effect.gen(function* () {
      const source = yield* sourceOf(VARIABLES, false);

      assert.deepStrictEqual(
        source,
        Option.some({
          keys: [3],
          list: 'https://other.test/versions.json',
        }),
      );
    });
  });

  it.effect('is never made of the environment and of the build together', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(stageSourceOfLauncher(VARIABLES, false));

      assert.strictEqual(failure._tag, 'ConfigError');
    }).pipe(
      inEnvironment({
        PERIHELION_STAGE_VERSIONS: 'https://other.test/versions.json',
      }),
    );
  });

  it.effect('comes from the build in one that is not packaged where the environment has none', () => {
    return Effect.gen(function* () {
      const source = yield* stageSourceOfLauncher(VARIABLES, false);

      assert.deepStrictEqual(
        Option.map(source, ({ list }) => {
          return list.href;
        }),
        Option.some('https://stage.test/versions.json'),
      );
    }).pipe(inEnvironment({}));
  });

  it.effect('comes from the build alone in a packaged one', () => {
    return Effect.gen(function* () {
      const source = yield* sourceOf(VARIABLES, true);

      assert.deepStrictEqual(
        source,
        Option.some({
          keys: [1, 2],
          list: 'https://stage.test/versions.json',
        }),
      );
    });
  });

  it.effect('is missing in a packaged one whose build carries none', () => {
    return Effect.gen(function* () {
      const source = yield* sourceOf({}, true);

      assert.deepStrictEqual(source, Option.none());
    });
  });
});
