import { assert, describe, it } from '@effect/vitest';
import { ConfigProvider, Effect, Option } from 'effect';

import { stageSourceOfBuild, stageSourceOfLauncher } from '#src/app/lib/stage-source-setting.ts';

/**
 * Variables of an environment, or of a build, by their names.
 */
type Variables = { readonly [Name in string]: string };

/**
 * The variables of a build that knows where the Stage is downloaded from.
 */
const VARIABLES = {
  PERIHELION_STAGE_KEY: 'AQID',
  PERIHELION_STAGE_RELEASES: 'https://stage.test/releases.json',
};

/**
 * The variables of a developer who downloads it from elsewhere.
 */
const OTHER_VARIABLES = {
  PERIHELION_STAGE_KEY: 'BAUG',
  PERIHELION_STAGE_RELEASES: 'https://other.test/releases.json',
};

/**
 * Runs with these variables as the whole environment.
 */
const inEnvironment = (variables: Variables) => {
  return Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(variables));
};

/**
 * The address and the key a Launcher downloads with, none where it has none, with the developer's variables around it.
 */
const sourceOf = Effect.fnUntraced(function* (built: Variables, isPackaged: boolean) {
  const source = yield* stageSourceOfLauncher(built, isPackaged);

  return Option.map(source, ({ list, publicKey }) => {
    return {
      key: [...publicKey],
      list: list.href,
    };
  });
}, inEnvironment(OTHER_VARIABLES));

describe('the setting of where the Stage is downloaded from', () => {
  it.effect('is written into a build with both variables', () => {
    return Effect.gen(function* () {
      const built = yield* stageSourceOfBuild;

      assert.deepStrictEqual(built, VARIABLES);
    }).pipe(inEnvironment(VARIABLES));
  });

  it.effect('leaves a build empty where neither variable is set', () => {
    return Effect.gen(function* () {
      const built = yield* stageSourceOfBuild;

      assert.deepStrictEqual(built, {});
    }).pipe(inEnvironment({}));
  });

  it.effect.each([
    {
      name: 'a key alone',
      variables: {
        PERIHELION_STAGE_KEY: 'AQID',
      },
    },
    {
      name: 'an address alone',
      variables: {
        PERIHELION_STAGE_RELEASES: 'https://stage.test/releases.json',
      },
    },
    {
      name: 'an address that is none',
      variables: {
        PERIHELION_STAGE_KEY: 'AQID',
        PERIHELION_STAGE_RELEASES: 'no address',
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
          key: [4, 5, 6],
          list: 'https://other.test/releases.json',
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
        PERIHELION_STAGE_RELEASES: 'https://other.test/releases.json',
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
        Option.some('https://stage.test/releases.json'),
      );
    }).pipe(inEnvironment({}));
  });

  it.effect('comes from the build alone in a packaged one', () => {
    return Effect.gen(function* () {
      const source = yield* sourceOf(VARIABLES, true);

      assert.deepStrictEqual(
        source,
        Option.some({
          key: [1, 2, 3],
          list: 'https://stage.test/releases.json',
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
