import { assert, describe, it } from '@effect/vitest';
import { type Schema, Struct } from 'effect';

import type { LegacyChoices } from '#src/app/r2-copy/model/legacy-records.ts';
import { stageAnswersOf } from '#src/app/r2-copy/model/legacy-stage-answers.ts';
import { CONFIRMED_CHOICES, CONFIRMED_STAGES, legacyInput } from '#tests/helpers/r2-layout-records.ts';

/**
 * The questionnaire every case converts against: a generation input with both images attached.
 */
const QUESTIONNAIRE = legacyInput();

/**
 * Choices whose questionnaire record confirmed the given options and asks the given stage next.
 */
const workflowChoices = (confirmed: Schema.JsonObject, nextStage = 'review_and_generate'): LegacyChoices => {
  return {
    workflow: {
      confirmed,
      nextStage,
      schemaVersion: 2,
    },
  };
};

/**
 * The confirmed replacement operation.
 */
const REPLACE = {
  id: 'replace' as const,
  label: 'Replace',
};

describe('Stage answers of the R2 choices', () => {
  it('converts every confirmed option into the answer of its catalog stage', () => {
    const { answers, issues } = stageAnswersOf(CONFIRMED_CHOICES, QUESTIONNAIRE);

    assert.deepStrictEqual(answers, {
      accessories: {
        id: 'none',
        label: 'No accessories',
      },
      clothing: {
        id: 'reference_outfit',
        label: 'Reference outfit',
      },
      expression: {
        id: 'gentle_smile',
        label: 'Gentle smile',
      },
      framing: {
        id: 'original_scene',
        label: 'Original scene',
      },
      gaze: {
        id: 'toward_camera',
        label: 'Toward camera',
      },
      hairDrape: {
        details: 'Over the left shoulder to the waist',
        id: 'front_drape',
        label: 'Front drape',
      },
      hairstyle: {
        hasLongVisibleHair: true,
        id: 'reference_hair',
        label: 'Reference hair',
      },
      operation: REPLACE,
      pose: {
        id: 'scene_pose',
        label: 'Scene pose',
      },
      target: {
        id: 'seated_woman',
        label: 'Seated woman',
      },
    });
    assert.deepStrictEqual(issues, []);
  });

  it('records short hair when the questionnaire neither confirmed nor asks a hair drape', () => {
    const choices = workflowChoices(Struct.omit(CONFIRMED_STAGES, ['hair_drape']));

    const { answers } = stageAnswersOf(choices, QUESTIONNAIRE);

    assert.isFalse(answers.hairstyle?.hasLongVisibleHair);
  });

  it('records long hair when the questionnaire asks a hair drape next', () => {
    const choices = workflowChoices(Struct.pick(CONFIRMED_STAGES, ['clothing', 'hairstyle', 'operation', 'pose', 'target']), 'hair_drape');

    const { answers } = stageAnswersOf(choices, QUESTIONNAIRE);

    assert.isTrue(answers.hairstyle?.hasLongVisibleHair);
  });

  it('takes the number of images of a confirmed bulk count from the questionnaire record', () => {
    const choices = {
      workflow: {
        bulk_count: 4,
        confirmed: {
          bulk_count: {
            id: 'four',
            label: 'Four images',
          },
        },
        schemaVersion: 2,
      },
    };

    const { answers } = stageAnswersOf(choices, QUESTIONNAIRE);

    assert.deepStrictEqual(answers.groupCount, {
      count: 4,
      id: 'four',
      label: 'Four images',
    });
  });

  it('drops a confirmed stage the catalog has no answer for and names it with the reason', () => {
    const choices = workflowChoices({
      operation: REPLACE,
      shoes_change: {
        id: 'red_shoes',
        label: 'Red shoes',
      },
    });

    const { answers, issues } = stageAnswersOf(choices, QUESTIONNAIRE);

    assert.deepStrictEqual(answers, {
      operation: REPLACE,
    });
    assert.deepStrictEqual(issues, ['Confirmed stages without a catalog answer were dropped: shoes_change (the stage catalog has no such stage)']);
  });

  it('drops a confirmed option that does not fit its stage and names it with the decode error', () => {
    const choices = workflowChoices({
      operation: REPLACE,
      pose: {
        id: 'Scene Pose',
        label: 'Scene pose',
      },
    });

    const { answers, issues } = stageAnswersOf(choices, QUESTIONNAIRE);

    assert.deepStrictEqual(answers, {
      operation: REPLACE,
    });
    assert.deepStrictEqual(issues, ['Confirmed stages without a catalog answer were dropped: pose (Expected a string matching the RegExp ^[a-z][a-z0-9_]{0,63}$\n  at ["pose"]["id"])']);
  });

  it('keeps no answer when the stage catalog refuses the confirmed answers', () => {
    const choices = workflowChoices({
      pose: {
        id: 'scene_pose',
        label: 'Scene pose',
      },
    });

    const { answers, issues } = stageAnswersOf(choices, QUESTIONNAIRE);

    assert.deepStrictEqual(answers, {});
    assert.deepStrictEqual(issues, ['The confirmed answers do not fit the stage catalog, so none were kept: Confirm the operation stage before pose']);
  });

  it('converts choices without a questionnaire record into no answer and no issue', () => {
    const choices = Struct.omit(CONFIRMED_CHOICES, ['workflow']);

    const converted = stageAnswersOf(choices, QUESTIONNAIRE);

    assert.deepStrictEqual(converted, {
      answers: {},
      issues: [],
    });
  });

  it('keeps no answer and names a questionnaire record of another schema version with the decode error', () => {
    const converted = stageAnswersOf(
      {
        workflow: {
          schemaVersion: 1,
        },
      },
      QUESTIONNAIRE,
    );

    assert.deepStrictEqual(converted, {
      answers: {},
      issues: ['Its choices.workflow is not a schemaVersion 2 questionnaire record, so no answer was kept: Missing key\n  at ["confirmed"]'],
    });
  });
});
