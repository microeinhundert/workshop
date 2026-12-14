import { assert, describe, it } from '@effect/vitest';
import type { WireArguments } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';

import { STAGE_ANSWER_FIELDS } from '#src/features/drafts/model/stage-answers.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The confirmed replace operation as a tool argument.
 */
const REPLACE = STAGE_ANSWER_FIELDS.operation.make({
  id: 'replace',
  label: 'Replace',
});

/**
 * A draft with its scene and person attached and no confirmed answers.
 */
const attachedDraft = Effect.gen(function* () {
  const fixture = yield* studio();
  const attached = yield* fixture.draftWithImages;

  const draft = yield* fixture.tool('compose_update', {
    answers: {
      generationMode: {
        id: 'walk_through',
        label: 'Walk through',
      },
    },
    draftId: attached.id,
  });

  return {
    draft,
    fixture,
  };
});

describe('Questionnaire stage answers', () => {
  it.effect('keeps the next Walk through question in chat across answer saves and draft reads', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* attachedDraft;

      const address = {
        draftId: draft.id,
      };

      const saved = yield* fixture.call('compose_update', {
        ...address,
        answers: {
          operation: REPLACE,
        },
      });

      const state = yield* fixture.call('compose_draft_state', address);
      const read = yield* fixture.call('compose_read', address);

      Array.forEach([saved, state, read], (result) => {
        assert.include(result.structuredContent, {
          awaiting: 'user',
          nextStage: 'target',
        });
        assert.isUndefined(result._meta?.draftCard);
      });
    });
  });

  it.effect('reads every stage of the catalog in the order it is asked', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const catalog = yield* fixture.tool('compose_stage_catalog');

      assert.deepStrictEqual(
        Array.map(catalog.stages, (stage) => {
          return stage.id;
        }),
        ['scene', 'person', 'generationMode', 'operation', 'target', 'placement', 'pose', 'clothing', 'hairstyle', 'hairDrape', 'expression', 'gaze', 'accessories', 'framing', 'lighting', 'groupCount', 'reviewAndGenerate'],
      );
    });
  });

  it.effect('answers a confirmed stage with the stage the draft asks next', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* attachedDraft;

      const updated = yield* fixture.tool('compose_update', {
        answers: {
          operation: REPLACE,
        },
        draftId: draft.id,
      });

      assert.strictEqual(updated.nextStage, 'target');
    });
  });

  it.effect('reads back the confirmed answers and the next stage', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* attachedDraft;
      yield* fixture.tool('compose_update', {
        answers: {
          operation: REPLACE,
        },
        draftId: draft.id,
      });

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.deepStrictEqual(read.answers, {
        generationMode: {
          id: 'walk_through',
          label: 'Walk through',
        },
        operation: REPLACE,
      });
      assert.strictEqual(read.nextStage, 'target');
    });
  });

  it.effect('rejects an answer that skips a stage as a validation failure', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* attachedDraft;

      const failure = yield* fixture.toolError('compose_update', {
        answers: {
          pose: {
            id: 'seated',
            label: 'Seated',
          },
        },
        draftId: draft.id,
      });

      assert.strictEqual(failure.message, 'Confirm the operation stage before pose');
    });
  });

  it.effect.each<{
    readonly answers: WireArguments;
    readonly name: string;
  }>([
    {
      answers: {
        mood: REPLACE,
      },
      name: 'an unknown stage ID',
    },
    {
      answers: {
        operation: {
          id: 'swap',
          label: 'Swap',
        },
      },
      name: 'an operation outside replace and add',
    },
    {
      answers: {
        operation: {
          id: 'replace',
        },
      },
      name: 'an option without a label',
    },
    {
      answers: {
        lighting: {
          id: 'Golden Hour',
          label: 'Golden hour',
        },
      },
      name: 'an option ID that is not snake_case',
    },
    {
      answers: {
        lighting: {
          crop: {
            bbox: [500, 100, 400, 300],
            from: 'ref_image_0',
          },
          id: 'golden_hour',
          label: 'Golden hour',
        },
      },
      name: 'a crop without a positive area',
    },
    {
      answers: {
        hairstyle: {
          id: 'loose_natural',
          label: 'Loose and natural',
        },
      },
      name: 'a hairstyle that does not say whether long hair is visible',
    },
  ])('refuses $name as invalid tool parameters', ({ answers }) => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* attachedDraft;

      const failure = yield* fixture.toolError('compose_update', {
        answers,
        draftId: draft.id,
      });

      assert.match(failure.message, /^Invalid parameters for tool 'compose_update'/u);
    });
  });

  it.effect('refuses a next stage set by the client', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* attachedDraft;

      const failure = yield* fixture.toolError('compose_update', {
        draftId: draft.id,
        nextStage: 'reviewAndGenerate',
      });

      assert.match(failure.message, /^Invalid parameters for tool 'compose_update'/u);
    });
  });
});
