import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef } from 'effect';

import { GENERATION_MODE_OPTIONS, MAX_VERIFICATION_RETRIES } from '#src/features/drafts/model/generation-mode.ts';
import { StageDefinitionSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { editArguments } from '#tests/helpers/follow-up-edits.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The saved choice made by one generation-mode option, and who its first creative stage waits for: the assistant under
 * Surprise me, the user in both walk-through modes.
 */
const MODE_CASES = Array.zipWith(GENERATION_MODE_OPTIONS, ['assistant', 'user', 'user'], (mode, awaiting) => {
  return {
    awaiting,
    mode,
  };
});

describe('Generation modes', () => {
  it.effect('asks for the mode immediately after both photos are saved', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const draft = yield* fixture.draftWithImages;

      assert.strictEqual(draft.nextStage, 'generationMode');
      assert.strictEqual(draft.awaiting, 'user');
      assert.deepStrictEqual(draft.answers, {});
    });
  });

  it.effect('publishes exactly three fixed choices with walk-through as the default', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const catalog = yield* fixture.tool('compose_stage_catalog');

      const mode = yield* Effect.fromOption(
        Array.findFirst(catalog.stages, (stage) => {
          return StageDefinitionSchema.guards.Choice(stage) && stage.id === 'generationMode';
        }),
      );

      assert.isTrue(StageDefinitionSchema.guards.Choice(mode));

      if (StageDefinitionSchema.guards.Choice(mode)) {
        assert.deepStrictEqual(mode.options, GENERATION_MODE_OPTIONS);
        assert.strictEqual(mode.defaultOptionId, 'walk_through');
      }

      assert.strictEqual(MAX_VERIFICATION_RETRIES, 5);
    });
  });

  it.effect.each(MODE_CASES)('persists $mode.label and advances to creative choices awaiting the $awaiting', ({ awaiting, mode }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;

      yield* fixture.tool('compose_update', {
        answers: {
          generationMode: mode,
        },
        draftId: draft.id,
      });

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.deepStrictEqual(read.answers.generationMode, mode);
      assert.strictEqual(read.nextStage, 'operation');
      assert.strictEqual(read.awaiting, awaiting);
      const submissions = yield* fixture.submissions;
      assert.lengthOf(submissions, 0);
    });
  });

  it.effect('requires mode selection before creative answers', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;

      const failure = yield* fixture.toolError('compose_update', {
        answers: {
          operation: {
            id: 'replace',
            label: 'Replace',
          },
        },
        draftId: draft.id,
      });

      assert.strictEqual(failure.message, 'Confirm the generationMode stage before operation');
    });
  });

  it.effect('requires both images before mode selection', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.tool('compose_create');
      yield* fixture.attach(draft.id, 'scene');

      const failure = yield* fixture.toolError('compose_update', {
        answers: {
          generationMode: {
            id: 'walk_through',
            label: 'Walk through',
          },
        },
        draftId: draft.id,
      });

      assert.strictEqual(failure.message, 'Confirm the person stage before generationMode');
    });
  });

  it.effect('refuses a fourth or custom generation mode', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;

      const failure = yield* fixture.toolError('compose_update', {
        answers: {
          generationMode: {
            id: 'unlimited',
            label: 'Unlimited retries',
          },
        },
        draftId: draft.id,
      });

      assert.match(failure.message, /^Invalid parameters for tool 'compose_update'/u);
    });
  });

  it.effect('accepts delegated creative answers in catalog order for Surprise me', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;

      const chosen = {
        id: 'scene_appropriate',
        label: 'Scene appropriate',
      };

      const updated = yield* fixture.tool('compose_update', {
        answers: {
          accessories: chosen,
          clothing: chosen,
          expression: chosen,
          framing: chosen,
          gaze: chosen,
          generationMode: {
            id: 'surprise_me',
            label: 'Surprise me',
          },
          hairstyle: {
            ...chosen,
            hasLongVisibleHair: false,
          },
          operation: {
            id: 'add',
            label: 'Add',
          },
          placement: chosen,
          pose: chosen,
        },
        draftId: draft.id,
      });

      assert.strictEqual(updated.nextStage, 'reviewAndGenerate');
      assert.strictEqual(updated.answers.generationMode?.id, 'surprise_me');
    });
  });

  it.effect('retains the submitted verification mode in correction children after the source draft changes', () => {
    return Effect.gen(function* () {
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
      yield* fixture.tool('compose_update', {
        answers: {
          generationMode: {
            id: 'surprise_me',
            label: 'Surprise me',
          },
        },
        draftId: ref.draftId,
      });

      const child = yield* fixture.tool('compose_edit', {
        ...editArguments(ref),
        purpose: 'correction',
      });

      assert.strictEqual(child.answers.generationMode?.id, 'walk_through_and_verify');
    });
  });
});
