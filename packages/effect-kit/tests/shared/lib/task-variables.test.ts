import { assert, it } from '@effect/vitest';
import { Config, ConfigProvider, Effect, Option, Record, Schema } from 'effect';

import { taskVariables } from '#src/shared/lib/task-variables.ts';

/**
 * The settings of a build the tests read.
 */
const SETTINGS = Config.schema(
  Schema.Struct({
    ACME_BASE_PATH: Schema.optionalKey(Schema.String),
    ACME_VERSIONS: Schema.optionalKey(Schema.String),
  }),
);

/**
 * The settings of a build whose process has some variables and whose runner holds others.
 */
const settingsWith = (process: { readonly [Name in string]: string }, runner: { readonly [Name in string]: string }) => {
  return SETTINGS.pipe(
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      taskVariables({
        ask: (name) => {
          return Option.getOrUndefined(Record.get(runner, name));
        },
        environment: ConfigProvider.fromEnv({
          env: process,
        }),
      }),
    ),
  );
};

it.effect('reads what the process has, and what only the runner holds from the runner', () => {
  return Effect.gen(function* () {
    const settings = yield* settingsWith(
      {
        ACME_BASE_PATH: '/process/',
      },
      {
        ACME_BASE_PATH: '/runner/',
        ACME_VERSIONS: 'https://acme.test/versions.json',
      },
    );

    assert.deepStrictEqual(settings, {
      ACME_BASE_PATH: '/process/',
      ACME_VERSIONS: 'https://acme.test/versions.json',
    });
  });
});

it.effect('has no value for a variable neither has, or that is empty', () => {
  return Effect.gen(function* () {
    const settings = yield* settingsWith(
      {
        ACME_BASE_PATH: '',
        HOME: '/home/ada',
      },
      {
        ACME_VERSIONS: '',
      },
    );

    assert.deepStrictEqual(settings, {});
  });
});

it.effect('fails naming the variable the runner gave no answer for', () => {
  return Effect.gen(function* () {
    const variables = taskVariables({
      ask: () => {
        return assert.fail('the runner is gone');
      },
      environment: ConfigProvider.fromEnv({
        env: {},
      }),
    });

    const failure = yield* Effect.flip(variables.load(['ACME_BASE_PATH']));

    assert.strictEqual(failure._tag, 'SourceError');
    assert.include(failure.message, 'ACME_BASE_PATH');
  });
});
