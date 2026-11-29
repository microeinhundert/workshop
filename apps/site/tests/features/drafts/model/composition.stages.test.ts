import { assert, describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';
import { DateTime, Result, Struct, Tuple } from 'effect';

import { Composition } from '#src/features/drafts/model/composition.ts';
import { STAGE_ANSWER_FIELDS, type StageAnswers } from '#src/features/drafts/model/stage-answers.ts';
import { replaceFields } from '#src/shared/lib/replace-fields.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';
import { draft, image } from '#tests/helpers/complete-draft.ts';

/**
 * The confirmed replace operation.
 */
const REPLACE = STAGE_ANSWER_FIELDS.operation.make({
  id: 'replace',
  label: 'Replace',
});

/**
 * The confirmed add operation.
 */
const ADD = STAGE_ANSWER_FIELDS.operation.make({
  id: 'add',
  label: 'Add',
});

/**
 * A confirmed option of any plain choice stage.
 */
const OPTION = {
  id: 'choose_for_me',
  label: 'Choose for me',
};

/**
 * A confirmed hairstyle whose hair is visible at shoulder length or longer.
 */
const LONG_HAIR = {
  hasLongVisibleHair: true,
  id: 'loose_natural',
  label: 'Loose and natural',
};

/**
 * A confirmed hairstyle whose hair is short or hidden.
 */
const SHORT_HAIR = {
  hasLongVisibleHair: false,
  id: 'reference_hair',
  label: 'Reference hairstyle',
};

/**
 * The answers of a replacement up to its clothing.
 */
const DRESSED_REPLACEMENT = {
  clothing: OPTION,
  operation: REPLACE,
  pose: OPTION,
  target: OPTION,
};

/**
 * Every required answer of a replacement whose hair is short.
 */
const COMPLETE_REPLACEMENT: StageAnswers = {
  ...DRESSED_REPLACEMENT,
  accessories: OPTION,
  expression: OPTION,
  framing: OPTION,
  gaze: OPTION,
  hairstyle: SHORT_HAIR,
};

/**
 * The complete draft with the given confirmed answers.
 */
const answered = (answers: StageAnswers) => {
  return replaceFields(Composition, draft(), {
    answers: Struct.assign(Struct.pick(draft().answers, ['generationMode']), answers),
  });
};

/**
 * An empty draft with no images and no answers.
 */
const emptyDraft = () => {
  return Composition.create(DraftIdSchema.make('empty'), DateTime.makeUnsafe('2026-01-01T00:00:00.000Z'));
};

/**
 * The creative answers of a successful revision, with mode persistence tested separately.
 */
const requireCreativeAnswers = (revision: Result.Result<Composition, ValidationError>) => {
  return Result.map(revision, (composition) => {
    return Struct.omit(composition.answers, ['generationMode']);
  });
};

describe('Draft questionnaire stages', () => {
  describe('next stage', () => {
    it('asks for the scene first', () => {
      assert.strictEqual(emptyDraft().nextStage, 'scene');
    });

    it('asks for the person once the scene is attached', () => {
      const withScene = emptyDraft().attach('scene', image('scene-image'));

      assert.strictEqual(withScene.nextStage, 'person');
    });

    it('asks for the scene person to replace after a replace operation', () => {
      const draftState = answered({
        operation: REPLACE,
      });

      assert.strictEqual(draftState.nextStage, 'target');
    });

    it('asks for the placement after an add operation', () => {
      const draftState = answered({
        operation: ADD,
      });

      assert.strictEqual(draftState.nextStage, 'placement');
    });

    it('asks for the pose once the placement of an addition is confirmed', () => {
      const draftState = answered({
        operation: ADD,
        placement: OPTION,
      });

      assert.strictEqual(draftState.nextStage, 'pose');
    });

    it('asks how long visible hair falls after the hairstyle', () => {
      const draftState = answered({
        ...DRESSED_REPLACEMENT,
        hairstyle: LONG_HAIR,
      });

      assert.strictEqual(draftState.nextStage, 'hairDrape');
    });

    it('skips the hair drape for short or hidden hair', () => {
      const draftState = answered({
        ...DRESSED_REPLACEMENT,
        hairstyle: SHORT_HAIR,
      });

      assert.strictEqual(draftState.nextStage, 'expression');
    });

    it('reaches review and generation once every required stage is answered, optional stages unanswered', () => {
      assert.strictEqual(answered(COMPLETE_REPLACEMENT).nextStage, 'reviewAndGenerate');
    });

    it('requires the hair drape before review and generation when the hair is long', () => {
      const draftState = answered({
        ...COMPLETE_REPLACEMENT,
        hairstyle: LONG_HAIR,
      });

      assert.strictEqual(draftState.nextStage, 'hairDrape');
    });
  });

  describe('confirming answers', () => {
    it('confirms the next stage and keeps the earlier answers', () => {
      const revision = answered({
        operation: REPLACE,
      }).requireRevision({
        answers: {
          target: OPTION,
        },
      });

      assertSuccess(requireCreativeAnswers(revision), {
        operation: REPLACE,
        target: OPTION,
      });
    });

    it('confirms several stages of one revision in catalog order', () => {
      const revision = answered({}).requireRevision({
        answers: {
          operation: ADD,
          placement: OPTION,
          pose: OPTION,
        },
      });

      assertSuccess(requireCreativeAnswers(revision), {
        operation: ADD,
        placement: OPTION,
        pose: OPTION,
      });
    });

    it('confirms an optional stage at any point', () => {
      const revision = answered({}).requireRevision({
        answers: {
          lighting: OPTION,
        },
      });

      assertSuccess(requireCreativeAnswers(revision), {
        lighting: OPTION,
      });
    });

    it('drops the answer of a stage that no longer applies when an earlier answer changes', () => {
      const revision = answered({
        operation: REPLACE,
        target: OPTION,
      }).requireRevision({
        answers: {
          operation: ADD,
        },
      });

      assertSuccess(requireCreativeAnswers(revision), {
        operation: ADD,
      });
    });

    it('rejects an answer before the stages that precede it', () => {
      const revision = answered({}).requireRevision({
        answers: {
          pose: OPTION,
        },
      });

      assertFailure(
        revision,
        ValidationError.make({
          message: 'Confirm the operation stage before pose',
        }),
      );
    });

    it('rejects an answer before the images are attached', () => {
      const revision = emptyDraft().requireRevision({
        answers: {
          operation: REPLACE,
        },
      });

      assertFailure(
        revision,
        ValidationError.make({
          message: 'Confirm the scene stage before operation',
        }),
      );
    });

    it('rejects an answer to a stage whose condition does not hold', () => {
      const revision = answered({
        operation: REPLACE,
      }).requireRevision({
        answers: {
          placement: OPTION,
        },
      });

      assertFailure(
        revision,
        ValidationError.make({
          message: 'The placement stage does not apply to this draft',
        }),
      );
    });

    it('rejects an option that crops an image the draft does not have', () => {
      const revision = answered({
        operation: REPLACE,
      }).requireRevision({
        answers: {
          target: {
            ...OPTION,
            crop: {
              bbox: [100, 100, 500, 400],
              from: 'ref_image_5',
            },
          },
        },
      });

      assertFailure(
        revision,
        ValidationError.make({
          message: 'Option crops must name an attached image in the draft referenceMap',
        }),
      );
    });

    it('keeps an option that crops an attached image', () => {
      const target = STAGE_ANSWER_FIELDS.target.make({
        ...OPTION,
        crop: {
          bbox: Tuple.make(100, 100, 500, 400),
          from: 'ref_image_0',
        },
      });

      const revision = answered({
        operation: REPLACE,
      }).requireRevision({
        answers: {
          target,
        },
      });

      assertSuccess(requireCreativeAnswers(revision), {
        operation: REPLACE,
        target,
      });
    });
  });
});
