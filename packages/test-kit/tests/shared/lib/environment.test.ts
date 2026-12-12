import { assert, describe, it } from '@effect/vitest';
import { Config, Effect, Option } from 'effect';

import { withEnvironment } from '#src/shared/lib/environment.ts';

describe('With environment', () => {
  it.effect('reads the given variables and none of the real environment', () => {
    return Effect.gen(function* () {
      const set = yield* Config.String('TMPDIR').pipe(
        withEnvironment({
          TMPDIR: '/private/tmp',
        }),
      );

      const unset = yield* Config.option(Config.String('PATH')).pipe(withEnvironment({}));

      assert.deepStrictEqual([set, Option.isNone(unset)], ['/private/tmp', true]);
    });
  });
});
