import { assert, layer } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { answerAlways, answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect } from 'effect';

import { Generation } from '#src/features/generations/model/generation.ts';
import { BflError, BflResultExpired } from '#src/shared/model/bfl-failures.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { submitted } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * Download of a result whose delivery URL expired.
 */
const expiredDownload = () => {
  return Effect.fail(
    BflError.make({
      message: 'The delivery URL expired',
      reason: BflResultExpired.make(),
    }),
  );
};

layer(applicationLayer, {
  buildPerTest: true,
})('Results that expired before they were saved', (it) => {
  it.effect('records the generation as rejected with a message that the result expired', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerAlways(applicationFixture.generator.download, expiredDownload);

      const polled = yield* app.poll(ref);

      assert.instanceOf(polled, Generation);
      assert.strictEqual(polled.status, 'Rejected');
      assert.include(polled.message ?? '', 'The result expired before it could be saved');
      assert.include(polled.message ?? '', 'nothing more will be charged');
      assertSome(polled.error, polled.message);
    });
  });

  it.effect('releases the draft, so a new request submits again', () => {
    return Effect.gen(function* () {
      const applicationFixture = yield* ApplicationFixture;
      const { app, ref } = yield* submitted;
      answerNext(applicationFixture.generator.download, expiredDownload);
      yield* app.poll(ref);

      yield* app.generate({
        ...ref,
        requestId: RequestIdSchema.make('second-attempt'),
      });

      yield* expectSubmissions(2);
    });
  });
});
