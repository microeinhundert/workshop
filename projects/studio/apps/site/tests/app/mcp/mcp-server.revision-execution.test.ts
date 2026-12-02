import { assert, describe, it } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Array, Effect, MutableRef, pipe, String } from 'effect';

import { GENERATION_MODE_OPTIONS, type GenerationModeAnswerSchema } from '#src/features/drafts/model/generation-mode.ts';
import type { StageAnswers } from '#src/features/drafts/model/stage-answers.ts';
import { preparedSurprise, SURPRISE_CAPTION } from '#tests/helpers/surprise-scenario.ts';

/**
 * The requested long, straight hairstyle and its explicitly requested drape.
 */
const REVISION_ANSWERS: StageAnswers = {
  hairDrape: {
    id: 'behind_shoulders',
    label: 'Behind the shoulders',
  },
  hairstyle: {
    hasLongVisibleHair: true,
    id: 'loose_straight',
    label: 'Straight hair to the knees',
  },
};

/**
 * A complete caption retaining the source composition while replacing the short hairstyle.
 */
const REVISION_PROMPT = pipe(SURPRISE_CAPTION, String.replace('short reference hairstyle', 'straight brown hair reaching her knees behind her shoulders'));

/**
 * A completed local source image in the selected mode, with no real provider requests.
 */
const completedSource = Effect.fnUntraced(function* (mode: typeof GenerationModeAnswerSchema.Type) {
  const { fixture, ref } = yield* preparedSurprise;
  yield* fixture.tool('compose_update', {
    answers: {
      generationMode: mode,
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
 * The saved child and source state of a requested hair revision, before child submission.
 */
const preparedRevision = Effect.fnUntraced(function* (mode: typeof GenerationModeAnswerSchema.Type) {
  const { fixture, ref } = yield* completedSource(mode);

  const original = yield* fixture.tool('compose_draft_state', {
    draftId: ref.draftId,
  });

  const child = yield* fixture.tool('compose_edit', {
    ...ref,
    instruction: 'Extend her straight hair to her knees behind her shoulders',
    purpose: 'user_edit',
  });

  const saved = yield* fixture.tool('compose_update', {
    answers: REVISION_ANSWERS,
    boxes: child.boxes,
    draftId: child.id,
    prompt: REVISION_PROMPT,
  });

  return {
    fixture,
    original,
    ref,
    saved,
  };
});

/**
 * Each supported mode keeps the same explicit one-version revision contract.
 */
const MODE_CASES = Array.map(GENERATION_MODE_OPTIONS, (mode) => {
  return {
    mode,
  };
});

describe('Requested revision execution', () => {
  it.effect.each(MODE_CASES)('generates and inspects one child while preserving the $mode.label source', ({ mode }) => {
    return Effect.gen(function* () {
      const { fixture, original, ref, saved } = yield* preparedRevision(mode);

      const childRef = {
        draftId: saved.id,
        requestId: 'requested-hair-revision',
      };

      assert.isFalse(saved.revisionPending);
      assert.strictEqual(saved.nextStage, 'reviewAndGenerate');
      assert.strictEqual(saved.awaiting, 'assistant');
      assert.deepStrictEqual(saved.answers.generationMode, mode);
      yield* fixture.tool('compose_generate', childRef);
      yield* fixture.tool('compose_generate', childRef);
      const ready = yield* fixture.tool('compose_poll', childRef);
      const result = yield* fixture.tool('compose_result', childRef);
      const pixels = yield* fixture.tool('compose_inspect_image', childRef);

      const parent = yield* fixture.tool('compose_draft_state', {
        draftId: ref.draftId,
      });

      const submissions = yield* fixture.submissions;

      assert.strictEqual(ready.status, 'Ready');
      assert.include(result.result.viewUrl, saved.id);
      assert.strictEqual(pixels.draftId, saved.id);
      assert.isAbove(pixels.image.data.length, 0);
      assert.deepStrictEqual(parent, original);
      assert.lengthOf(submissions, 2);
    });
  });

  it.effect('does not submit anything merely by preparing and saving a revision', () => {
    return Effect.gen(function* () {
      const mode = yield* firstOf(GENERATION_MODE_OPTIONS);
      const { fixture, saved } = yield* preparedRevision(mode);

      const history = yield* fixture.tool('compose_history', {
        draftId: saved.id,
      });

      const submissions = yield* fixture.submissions;

      assert.isEmpty(history.generations);
      assert.lengthOf(submissions, 1);
    });
  });
});
