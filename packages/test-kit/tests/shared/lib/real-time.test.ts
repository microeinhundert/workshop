import { assert, it } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { inRealTime } from '#src/shared/lib/real-time.ts';

it.effect('gives what the exchange gives, on the real clock, which a test clock would hold still', () => {
  return Effect.gen(function* () {
    const answer = yield* Effect.sleep(Duration.millis(20)).pipe(Effect.as('answered'), inRealTime('The exchange'));

    assert.strictEqual(answer, 'answered');
  });
});

it.effect('fails the test with a defect that names an exchange that hangs, before Vitest’s own timeout', () => {
  return Effect.gen(function* () {
    const defect = yield* Effect.never.pipe(
      inRealTime('The exchange'),
      Effect.catchDefect((cause) => {
        return Effect.succeed(globalThis.String(cause));
      }),
    );

    assert.strictEqual(defect, 'The exchange did not end within 4s of real time');
  });
});
