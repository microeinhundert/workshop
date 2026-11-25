import { Array, Schema } from 'effect';

import type { StageAnswers } from '#src/features/drafts/model/stage-answers.ts';
import { FINAL_STAGE, STAGE_CATALOG, StageDefinitionSchema, type StageId } from '#src/features/drafts/model/stage-catalog.ts';

/**
 * Who a draft waits for at its next stage: the user, who attaches an image or selects an option, or the assistant,
 * which answers the stage itself and keeps working in the same turn.
 */
export const AwaitingSchema = Schema.Literals(['user', 'assistant']);

/**
 * Who a draft waits for at its next stage.
 */
type Awaiting = typeof AwaitingSchema.Type;

/**
 * The stage that delegates creative decisions, which the user always answers.
 */
const MODE_STAGE: StageId = 'generationMode';

/**
 * Whether a stage is a creative choice: a choice stage other than the generation mode.
 */
const isCreativeChoice = (stage: StageId) => {
  return (
    stage !== MODE_STAGE &&
    Array.some(STAGE_CATALOG, (definition) => {
      return StageDefinitionSchema.guards.Choice(definition) && definition.id === stage;
    })
  );
};

/**
 * Who the draft waits for at its next stage: the assistant prepares and submits the final stage and, under Surprise
 * me, answers every creative choice; every image, the mode and the creative choices of the walk-through modes wait
 * for the user.
 */
export const awaitingAt = (stage: StageId, answers: StageAnswers): Awaiting => {
  if (stage === FINAL_STAGE) {
    return 'assistant';
  }

  if (answers.generationMode?.id === 'surprise_me' && isCreativeChoice(stage)) {
    return 'assistant';
  }

  return 'user';
};
