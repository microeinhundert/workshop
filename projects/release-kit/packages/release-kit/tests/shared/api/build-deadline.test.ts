import { assert, describe, it } from '@effect/vitest';
import { ConfigProvider, Duration, Effect } from 'effect';
import { TestClock } from 'effect/testing';

import { buildTimeLeft } from '#src/shared/api/build-deadline.ts';

/**
 * A process environment.
 */
type Environment = { readonly [key in string]: string };

/**
 * How long a command of the build may take ten minutes after the test clock's start, with the given end of the build
 * job in the environment, half an hour being its usual limit.
 */
const timeLeft = Effect.fnUntraced(function* (env: Environment) {
  yield* TestClock.adjust(Duration.minutes(10));

  const provider = ConfigProvider.fromEnv({
    env,
  });

  return yield* buildTimeLeft(Duration.minutes(30)).pipe(Effect.provideService(ConfigProvider.ConfigProvider, provider));
});

/**
 * A row of the table: the environment, and the minutes a command then gets.
 */
interface DeadlineRow {
  readonly env: Environment;
  readonly minutes: number;
  readonly title: string;
}

describe('Build deadline', () => {
  it.effect.each<DeadlineRow>([
    {
      env: {},
      minutes: 30,
      title: 'its usual limit outside the workflow, where nothing says when the job ends',
    },
    {
      env: {
        RELEASE_KIT_BUILD_ENDS: '3600',
      },
      minutes: 45,
      title: 'all that is left of the job but five minutes, longer than its usual limit too',
    },
    {
      env: {
        RELEASE_KIT_BUILD_ENDS: '660',
      },
      minutes: 1,
      title: 'a minute where the steps before it left no time',
    },
    {
      env: {
        RELEASE_KIT_BUILD_ENDS: 'soon',
      },
      minutes: 30,
      title: 'its usual limit where the end is no time',
    },
  ])('gives a command $title', ({ env, minutes }) => {
    return Effect.gen(function* () {
      const left = yield* timeLeft(env);

      assert.strictEqual(Duration.toMinutes(left), minutes);
    });
  });
});
