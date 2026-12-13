import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { preparedSurprise } from '#tests/helpers/surprise-scenario.ts';

describe('Submission plan', () => {
  it.effect('requires a new plan for a changed creative answer', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* preparedSurprise;

      const changed = yield* fixture.tool('compose_update', {
        answers: {
          expression: {
            id: 'gentle_smile',
            label: 'Gentle smile',
          },
        },
        draftId: ref.draftId,
      });

      assert.isFalse(changed.planReady);
      assert.isTrue(changed.revisionPending);
      yield* fixture.toolError('compose_generate', ref);
      const submissions = yield* fixture.submissions;
      assert.isEmpty(submissions);
    });
  });

  it.effect('keeps a hold through edits and recovery until explicitly released', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* preparedSurprise;

      const address = {
        draftId: ref.draftId,
      };

      yield* fixture.tool('compose_update', {
        ...address,
        held: true,
      });
      yield* fixture.tool('compose_update', {
        ...address,
        resolution: '4k',
      });
      const saved = yield* fixture.tool('compose_draft_state', address);
      assert.isTrue(saved.held);
      assert.isFalse(saved.planReady);
      yield* fixture.toolError('compose_generate', ref);
      yield* fixture.toolError('compose_generate_group', {
        ...ref,
        count: 2,
      });
      const submissions = yield* fixture.submissions;
      assert.isEmpty(submissions);

      const released = yield* fixture.tool('compose_update', {
        ...address,
        held: false,
      });

      assert.isTrue(released.planReady);
      yield* fixture.tool('compose_generate', ref);
      yield* fixture.tool('compose_generate', ref);
      const sent = yield* fixture.submissions;
      assert.lengthOf(sent, 1);
    });
  });
});
