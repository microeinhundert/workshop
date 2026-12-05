import { layer } from '@effect/vitest';
import { Duration, Effect, Layer } from 'effect';

/**
 * How long each test of {@link layer} below is given, as a Duration.
 */
const TIMEOUT = Duration.millis(500);

/**
 * Two tests that outlast their timeout, in a suite built as the build lock's are (a layer per test, run at once, on the
 * live clock). Run only by `tests/helpers/timeout-fixture.test.ts`, which names the timeout it expects in the report.
 */
layer(Layer.empty, {
  buildPerTest: true,
  concurrent: true,
  excludeTestServices: true,
})('A suite whose tests outlast their timeout', (it) => {
  it.effect(
    'waits past it',
    () => {
      return Effect.sleep(Duration.seconds(3));
    },
    Duration.toMillis(TIMEOUT),
  );

  it.effect(
    'and so does this one',
    () => {
      return Effect.sleep(Duration.seconds(3));
    },
    Duration.toMillis(TIMEOUT),
  );
});
