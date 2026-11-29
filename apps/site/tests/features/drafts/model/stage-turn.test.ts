import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { GENERATION_MODE_OPTIONS, GenerationModeAnswerSchema } from '#src/features/drafts/model/generation-mode.ts';
import type { StageId } from '#src/features/drafts/model/stage-catalog.ts';
import { awaitingOf } from '#src/features/drafts/model/stage-turn.ts';
import { RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The stages that wait for the user whatever the mode: the two images and the mode itself.
 */
const USER_STAGES: readonly {
  readonly stage: StageId;
}[] = [
  {
    stage: 'scene',
  },
  {
    stage: 'person',
  },
  {
    stage: 'generationMode',
  },
];

/**
 * Creative choice stages, unconditional and conditional.
 */
const CREATIVE_STAGES: readonly {
  readonly stage: StageId;
}[] = [
  {
    stage: 'operation',
  },
  {
    stage: 'target',
  },
  {
    stage: 'pose',
  },
  {
    stage: 'hairDrape',
  },
  {
    stage: 'framing',
  },
];

/**
 * Every saved generation mode as the answers of a draft.
 */
const MODE_ANSWERS = Array.map(GENERATION_MODE_OPTIONS, (generationMode) => {
  return {
    answers: {
      generationMode,
    },
    mode: generationMode.id,
  };
});

/**
 * The answers of a draft whose saved mode is Surprise me.
 */
const SURPRISE_ME = {
  generationMode: GenerationModeAnswerSchema.make({
    id: 'surprise_me',
    label: 'Surprise me',
  }),
};

/**
 * The saved modes in which the user answers every creative choice.
 */
const WALK_THROUGH_ANSWERS = Array.filter(MODE_ANSWERS, ({ mode }) => {
  return mode !== 'surprise_me';
});

describe('Stage turn', () => {
  it.each(USER_STAGES)('waits for the user at the $stage stage under Surprise me', ({ stage }) => {
    assert.strictEqual(
      awaitingOf({
        answers: SURPRISE_ME,
        nextStage: stage,
      }),
      'user',
    );
  });

  it.each(CREATIVE_STAGES)('leaves the $stage choice to the assistant under Surprise me', ({ stage }) => {
    assert.strictEqual(
      awaitingOf({
        answers: SURPRISE_ME,
        nextStage: stage,
      }),
      'assistant',
    );
  });

  it.each(WALK_THROUGH_ANSWERS)('waits for the user at a creative choice under $mode', ({ answers }) => {
    assert.strictEqual(
      awaitingOf({
        answers,
        nextStage: 'pose',
      }),
      'user',
    );
  });

  it.each(MODE_ANSWERS)('waits for the result once a request is submitted under $mode', ({ answers }) => {
    assert.strictEqual(
      awaitingOf({
        answers,
        lastJob: RequestIdSchema.make('submitted-request'),
        nextStage: 'reviewAndGenerate',
      }),
      'result',
    );
  });

  it.each(MODE_ANSWERS)('leaves the final stage to the assistant under $mode', ({ answers }) => {
    assert.strictEqual(
      awaitingOf({
        answers,
        nextStage: 'reviewAndGenerate',
      }),
      'assistant',
    );
  });
});
