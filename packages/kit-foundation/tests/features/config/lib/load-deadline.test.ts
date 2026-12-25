import { assert, describe, it } from '@effect/vitest';
import { forkUntilSleeping } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

import { CONFIG_LOAD_DEADLINE, withLoadDeadline } from '#src/features/config/lib/load-deadline.ts';
import { ConfigInvalid } from '#src/features/config/model/config-failures.ts';
import { DEMO_TOOL } from '#tests/helpers/demo-tool.ts';

/**
 * The configuration file every case loads.
 */
const CONFIG_FILE = '/work/demo.config.ts';

/**
 * The given loading under the demo tool's deadline for {@link CONFIG_FILE}.
 */
const underDeadline = withLoadDeadline(DEMO_TOOL, CONFIG_FILE);

describe('Load deadline', () => {
  it('gives a configuration five seconds to load', () => {
    assert.isTrue(Duration.equals(CONFIG_LOAD_DEADLINE, Duration.seconds(5)));
  });

  it.effect('fails as ConfigUnloadable, with a fix, when the loading does not finish within the deadline', () => {
    return Effect.gen(function* () {
      const fiber = yield* forkUntilSleeping(underDeadline(Effect.never), CONFIG_LOAD_DEADLINE);

      yield* TestClock.adjust(CONFIG_LOAD_DEADLINE);
      const failure = yield* fiber.pipe(Fiber.join, Effect.flip);

      assert.deepStrictEqual(
        [failure._tag, failure.files, failure.message, failure.fix],
        [
          'ConfigUnloadable',
          [CONFIG_FILE],
          'The demo configuration /work/demo.config.ts could not be loaded: it did not load within 5s.',
          'Make /work/demo.config.ts and the modules it imports load without throwing or waiting, then run `demo-kit config check` until it passes.',
        ],
      );
    });
  });

  it.effect('fails as ConfigUnloadable, naming the defect and holding it, when the loading dies', () => {
    return Effect.gen(function* () {
      const defect = new RangeError('no rules today');

      const failure = yield* Effect.die(defect).pipe(underDeadline, Effect.flip);

      assert.strictEqual(failure.cause, defect);
      assert.deepStrictEqual([failure._tag, failure.message], ['ConfigUnloadable', 'The demo configuration /work/demo.config.ts could not be loaded: RangeError: no rules today.']);
    });
  });

  it.effect('keeps a loading that finishes in time, and its own failure', () => {
    return Effect.gen(function* () {
      const invalid = ConfigInvalid.make({
        files: [CONFIG_FILE],
        fix: 'Correct it.',
        message: 'It is invalid.',
      });

      const loaded = yield* underDeadline(Effect.succeed('loaded'));
      const failure = yield* Effect.fail(invalid).pipe(underDeadline, Effect.flip);

      assert.strictEqual(loaded, 'loaded');
      assert.strictEqual(failure, invalid);
    });
  });
});
