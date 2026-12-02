import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, MutableRef } from 'effect';

import { MAX_VERIFICATION_RETRIES } from '#src/features/drafts/model/generation-mode.ts';
import type { WireRef } from '#tests/helpers/addresses.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';
import { editArguments } from '#tests/helpers/follow-up-edits.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Failure of an edit of a verified composition that does not say who asked for it.
 */
const STATE_PURPOSE = 'State the edit purpose: correction for a Walk through and verify correction, user_edit for a change the user asked for';

/**
 * Failure of an automatic correction of a composition whose mode does not authorize corrections.
 */
const CORRECTION_UNAUTHORIZED = 'Automatic corrections need Walk through and verify; use user_edit for a change the user asked for';

/**
 * Failure of a correction past the verification budget.
 */
const BUDGET_SPENT = `This composition already used its ${MAX_VERIFICATION_RETRIES} paid verification corrections; deliver the best inspected version`;

/**
 * Failure of a group request on a correction draft.
 */
const SINGLE_CORRECTION = 'A correction generates one image; submit it with compose_generate';

/**
 * Completes a first generation in Walk through and verify.
 */
const verifiedCompletion = Effect.gen(function* () {
  const fixture = yield* studio();
  const { ref } = yield* fixture.prepared;
  yield* fixture.tool('compose_update', {
    answers: {
      generationMode: {
        id: 'walk_through_and_verify',
        label: 'Walk through and verify',
      },
    },
    draftId: ref.draftId,
  });
  yield* fixture.tool('compose_generate', ref);
  MutableRef.set(fixture.state.ready, true);
  yield* fixture.tool('compose_poll', ref);

  return {
    fixture,
    ref,
  };
});

/**
 * Who asked for an edit, and the request its child draft is submitted under.
 */
interface EditRequest {
  readonly purpose: string;
  readonly requestId: string;
}

/**
 * Branches an edit of the source with the given purpose and saves its revised prompt, returning the child's request.
 */
const revisedChild = Effect.fn('revisedChild')(function* (fixture: Studio, source: WireRef, { purpose, requestId }: EditRequest) {
  const child = yield* fixture.tool('compose_edit', {
    ...editArguments(source),
    purpose,
  });

  yield* fixture.tool('compose_update', {
    draftId: child.id,
    prompt: `${CAPTION} Her hair reaches her knees.`,
  });

  const ref: WireRef = {
    draftId: child.id,
    requestId,
  };

  return ref;
});

/**
 * Generates one correction of the source and polls it to completion.
 */
const corrected = Effect.fn('corrected')(function* (fixture: Studio, source: WireRef, requestId: string) {
  const ref = yield* revisedChild(fixture, source, {
    purpose: 'correction',
    requestId,
  });

  yield* fixture.tool('compose_generate', ref);
  yield* fixture.tool('compose_poll', ref);

  return ref;
});

/**
 * Chains the given number of completed corrections, each correcting the one before it, returning the last.
 */
const correctionChain = Effect.fn('correctionChain')(function* (fixture: Studio, root: WireRef, count: number) {
  return yield* Effect.reduce(Array.range(1, count), Function.constant(root), (source, attempt) => {
    return corrected(fixture, source, `correction-${attempt}`);
  });
});

describe(
  'Verification budget',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('requires a stated purpose to edit a verified composition', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* verifiedCompletion;

        const failure = yield* fixture.toolError('compose_edit', editArguments(ref));

        assert.strictEqual(failure.message, STATE_PURPOSE);
      });
    });

    it.effect('rejects an automatic correction outside Walk through and verify', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const { ref } = yield* fixture.completed;

        const failure = yield* fixture.toolError('compose_edit', {
          ...editArguments(ref),
          purpose: 'correction',
        });

        assert.strictEqual(failure.message, CORRECTION_UNAUTHORIZED);
      });
    });

    it.effect(`submits ${MAX_VERIFICATION_RETRIES} chained corrections and refuses the next before paying for it`, () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* verifiedCompletion;
        const last = yield* correctionChain(fixture, ref, MAX_VERIFICATION_RETRIES);

        const next = yield* revisedChild(fixture, last, {
          purpose: 'correction',
          requestId: 'correction-over',
        });

        const failure = yield* fixture.toolError('compose_generate', next);

        const submissions = yield* fixture.submissions;
        assert.strictEqual(failure.message, BUDGET_SPENT);
        assert.lengthOf(submissions, 1 + MAX_VERIFICATION_RETRIES);
      });
    });

    it.effect('shares the budget across sibling corrections of one version', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* verifiedCompletion;
        yield* Effect.forEach(
          Array.range(1, MAX_VERIFICATION_RETRIES),
          (attempt) => {
            return corrected(fixture, ref, `sibling-${attempt}`);
          },
          {
            concurrency: 1,
          },
        );

        const next = yield* revisedChild(fixture, ref, {
          purpose: 'correction',
          requestId: 'sibling-over',
        });

        const failure = yield* fixture.toolError('compose_generate', next);

        assert.strictEqual(failure.message, BUDGET_SPENT);
      });
    });

    it.effect('counts a resubmitted correction request once', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* verifiedCompletion;
        const last = yield* correctionChain(fixture, ref, MAX_VERIFICATION_RETRIES - 1);
        yield* fixture.tool('compose_generate', last);

        const final = yield* revisedChild(fixture, last, {
          purpose: 'correction',
          requestId: 'correction-final',
        });

        const submitted = yield* fixture.tool('compose_generate', final);

        assert.strictEqual(submitted.requestId, 'correction-final');
      });
    });

    it.effect('starts a fresh budget for a change the user asked for', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* verifiedCompletion;
        yield* correctionChain(fixture, ref, MAX_VERIFICATION_RETRIES);

        const edit = yield* revisedChild(fixture, ref, {
          purpose: 'user_edit',
          requestId: 'user-edit',
        });

        yield* fixture.tool('compose_generate', edit);
        yield* fixture.tool('compose_poll', edit);

        const correction = yield* corrected(fixture, edit, 'after-user-edit');

        assert.strictEqual(correction.requestId, 'after-user-edit');
      });
    });

    it.effect('refuses a group request on a correction draft', () => {
      return Effect.gen(function* () {
        const { fixture, ref } = yield* verifiedCompletion;

        const child = yield* revisedChild(fixture, ref, {
          purpose: 'correction',
          requestId: 'correction-group',
        });

        const failure = yield* fixture.toolError('compose_generate_group', {
          ...child,
          count: 2,
        });

        assert.strictEqual(failure.message, SINGLE_CORRECTION);
      });
    });
  },
);
