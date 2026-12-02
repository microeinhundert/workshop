import { Array, Predicate, Schema } from 'effect';

import type { StageAnswers } from '#src/features/drafts/model/stage-answers.ts';
import { FinalStageIdSchema, STAGE_CATALOG, StageDefinitionSchema, type StageId } from '#src/features/drafts/model/stage-catalog.ts';
import type { RequestId } from '#src/shared/model/identifiers.ts';

/**
 * What a draft waits for: the user, who attaches an image or selects an option at its next stage; the assistant,
 * which answers that stage itself and keeps working in the same turn; or the result of the generation already
 * submitted from it, which is tracked and delivered and never submitted again.
 */
export const AwaitingSchema = Schema.Literals(['user', 'assistant', 'result']);

/**
 * What a draft waits for.
 */
type Awaiting = typeof AwaitingSchema.Type;

/**
 * What tells who a draft waits for: its confirmed answers, the request submitted from it, if any, and the stage it
 * asks next.
 */
interface DraftTurn {
  readonly answers: StageAnswers;
  readonly lastJob?: RequestId;
  readonly nextStage: StageId;
}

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
 * What the draft waits for: the result of the generation submitted from it, once there is one; otherwise the
 * assistant, which prepares and submits the final stage and, under Surprise me, answers every creative choice; and
 * otherwise the user, for every image, the mode and the creative choices of the walk-through modes.
 */
export const awaitingOf = ({ answers, lastJob, nextStage }: DraftTurn): Awaiting => {
  if (Predicate.isNotUndefined(lastJob)) {
    return 'result';
  }

  if (nextStage === FinalStageIdSchema.literal) {
    return 'assistant';
  }

  if (answers.generationMode?.id === 'surprise_me' && isCreativeChoice(nextStage)) {
    return 'assistant';
  }

  return 'user';
};
