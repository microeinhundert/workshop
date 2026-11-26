import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { generationRef } from '#tests/helpers/addresses.ts';
import { applicationLayer } from '#tests/helpers/application-fixture.ts';
import { prepared, submitted } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * Request ID of the group a draft starts.
 */
const GROUP_REQUEST = 'group-request';

layer(applicationLayer, {
  buildPerTest: true,
})('Claiming a draft for a generation group', (it) => {
  it.effect('refuses a group, paying nothing, while the generation submitted from the draft stands', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* submitted;

      const failure = yield* Effect.flip(
        app.submitGroup({
          ...generationRef(draft.id, GROUP_REQUEST),
          count: 2,
        }),
      );

      assert.strictEqual(failure._tag, 'ValidationError');
      assert.include(failure.message, `already submitted request ${ref.requestId}`);
      yield* expectSubmissions(1);
    });
  });

  it.effect('names the standing generation before checking what the group would submit', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* submitted;
      yield* app.attachImage({
        draftId: draft.id,
        file: {},
        purpose: '',
        role: 'scene',
      });

      const failure = yield* Effect.flip(
        app.submitGroup({
          ...generationRef(draft.id, GROUP_REQUEST),
          count: 2,
        }),
      );

      assert.include(failure.message, `already submitted request ${ref.requestId}`);
    });
  });

  it.effect('starts a group once the generation submitted from the draft is deleted', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* submitted;
      yield* app.deleteGeneration(ref);

      yield* app.submitGroup({
        ...generationRef(draft.id, GROUP_REQUEST),
        count: 2,
      });

      yield* expectSubmissions(3);
    });
  });

  it.effect('starts both of two groups requested from one draft at once', () => {
    return Effect.gen(function* () {
      const { app, draft } = yield* prepared;

      yield* Effect.all(
        [
          app.submitGroup({
            ...generationRef(draft.id, 'group-one'),
            count: 2,
          }),
          app.submitGroup({
            ...generationRef(draft.id, 'group-two'),
            count: 2,
          }),
        ],
        {
          concurrency: 'unbounded',
        },
      );

      yield* expectSubmissions(4);
    });
  });
});
