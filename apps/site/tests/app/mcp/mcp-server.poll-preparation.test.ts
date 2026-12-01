import { assert, describe, it } from '@effect/vitest';
import { Array, Cause, Effect, ErrorReporter, Layer, MutableRef } from 'effect';

import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { probedPreviews } from '#tests/helpers/probed-previews.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe(
  'Preparing the previews of a polled result',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.live('answers a poll that finds the image ready when preparing its previews crashes, and reports the defect', () => {
      return Effect.gen(function* () {
        const { layer, probe } = yield* probedPreviews;
        const reported = MutableRef.make<readonly Cause.Cause<unknown>[]>([]);

        const reporter = ErrorReporter.layer([
          ErrorReporter.make(({ cause }) => {
            MutableRef.update(reported, Array.append(cause));
          }),
        ]);

        const fixture = yield* studio({
          replacements: Layer.merge(layer, reporter),
        });

        const { ref } = yield* fixture.submitted;
        MutableRef.set(probe.mode, 'crash');
        MutableRef.set(fixture.state.ready, true);

        const response = yield* fixture.call('compose_poll', ref);

        assert.isNotTrue(response.isError);
        assert.isDefined(response.structuredContent);
        assert.isTrue(Array.some(MutableRef.get(reported), Cause.hasDies));
      });
    });
  },
);
