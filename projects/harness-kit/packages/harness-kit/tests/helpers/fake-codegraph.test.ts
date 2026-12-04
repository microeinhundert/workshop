import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

import { awaitRecordedBuilds, RECORDED_BUILDS } from '#tests/helpers/fake-codegraph.ts';

layer(NodeServices.layer)('The stand-in CodeGraph', (it) => {
  it.effect.each([
    {
      recorded: '',
      state: 'created but not yet written',
    },
    {
      recorded: 'init --ye',
      state: 'written in part',
    },
  ])('waits for a build to record its whole line while its record is $state, as the shell leaves it while it appends', ({ recorded }) => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        [RECORDED_BUILDS]: recorded,
      });

      // Live clock: the wait looks at a file a process writes on real time, never on the test clock.
      const waiting = yield* awaitRecordedBuilds(root, 1).pipe(TestClock.withLive, Effect.forkChild);

      // Live clock: the wait has to read the record before it is whole, as it does while the shell appends.
      yield* Duration.millis(200).pipe(Effect.sleep, TestClock.withLive);
      yield* writeFiles(root, {
        [RECORDED_BUILDS]: `init --yes ${root}\n`,
      });

      const builds = yield* Fiber.join(waiting);

      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
    });
  });
});
