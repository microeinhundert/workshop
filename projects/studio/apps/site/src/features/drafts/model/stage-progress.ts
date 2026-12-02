import { Array, Filter, Function, Option, pipe, Predicate, Result, Struct } from 'effect';

import type { ReferenceImages, ReferenceSet } from '#src/features/drafts/model/reference-images.ts';
import type { StageAnswers } from '#src/features/drafts/model/stage-answers.ts';
import { FinalStageIdSchema, STAGE_CATALOG, StageConditionSchema, StageDefinitionSchema, type StageId } from '#src/features/drafts/model/stage-catalog.ts';
import type { StageOption } from '#src/features/drafts/model/stage-option.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * What the progress through the questionnaire is derived from: the attached scene and person and the confirmed
 * answers.
 */
interface QuestionnaireState extends Pick<ReferenceSet, 'person' | 'scene'> {
  readonly answers: StageAnswers;
}

/**
 * A stage answered by selecting an option.
 */
type ChoiceStage = typeof StageDefinitionSchema.cases.Choice.Type;

/**
 * The choice stages of the catalog, in order.
 */
const CHOICE_STAGES = Array.filter(STAGE_CATALOG, StageDefinitionSchema.guards.Choice);

/**
 * A ValidationError carrying the given message.
 */
const invalid = (message: string) => {
  return ValidationError.make({
    message,
  });
};

/**
 * Whether a stage's condition holds for the confirmed answers.
 */
const isConditionMet = (answers: StageAnswers) => {
  return StageConditionSchema.match({
    LongVisibleHair: () => {
      return answers.hairstyle?.hasLongVisibleHair === true;
    },
    OperationChosen: (condition) => {
      return answers.operation?.id === condition.operation;
    },
  });
};

/**
 * Whether a choice stage applies to the confirmed answers: it has no condition, or its condition holds.
 */
const appliesTo = (stage: ChoiceStage, answers: StageAnswers) => {
  return Predicate.isUndefined(stage.condition) || isConditionMet(answers)(stage.condition);
};

/**
 * Whether a choice stage must be answered.
 */
const isRequired: Predicate.Predicate<ChoiceStage> = ({ isOptional }) => {
  return !isOptional;
};

/**
 * The check that a choice stage applies given the answers so far.
 */
const appliesWith = (answers: StageAnswers): Predicate.Predicate<ChoiceStage> => {
  return (stage) => {
    return appliesTo(stage, answers);
  };
};

/**
 * The check that a choice stage has no answer yet.
 */
const isUnanswered = (answers: StageAnswers): Predicate.Predicate<ChoiceStage> => {
  return ({ id }) => {
    return Predicate.isUndefined(answers[id]);
  };
};

/**
 * The check that a choice stage still waits for an answer: it is required, it applies and it has none.
 */
const isPendingChoice = (answers: StageAnswers): Predicate.Predicate<ChoiceStage> => {
  return pipe(isRequired, Predicate.and(appliesWith(answers)), Predicate.and(isUnanswered(answers)));
};

/**
 * Whether a stage still waits for the user: a missing image, an unanswered required stage that applies, or the final
 * stage, which always waits.
 */
const isPending = (state: QuestionnaireState) => {
  return StageDefinitionSchema.match({
    Choice: (stage) => {
      return isPendingChoice(state.answers)(stage);
    },
    Final: Function.constTrue,
    Upload: (stage) => {
      return Predicate.isUndefined(state[stage.id]);
    },
  });
};

/**
 * The stage the questionnaire asks next: the first stage of the catalog that still waits for the user.
 */
export const nextStage = (state: QuestionnaireState): StageId => {
  return pipe(
    Array.findFirst(STAGE_CATALOG, isPending(state)),
    Option.map((stage) => {
      return stage.id;
    }),
    Option.getOrElse(() => {
      return FinalStageIdSchema.literal;
    }),
  );
};

/**
 * Fails unless a confirmed stage may be answered in the given state: an optional stage always may, a required one
 * only when it applies and every stage before it is answered.
 */
const requireConfirmable = (stage: ChoiceStage, state: QuestionnaireState): Result.Result<void, ValidationError> => {
  if (stage.isOptional) {
    return Result.void;
  }

  if (!appliesTo(stage, state.answers)) {
    return Result.fail(invalid(`The ${stage.id} stage does not apply to this draft`));
  }

  const earlierStages = Array.takeWhile(STAGE_CATALOG, (earlier) => {
    return earlier.id !== stage.id;
  });

  return Option.match(Array.findFirst(earlierStages, isPending(state)), {
    onNone: () => {
      return Result.void;
    },
    onSome: (pending) => {
      return Result.fail(invalid(`Confirm the ${pending.id} stage before ${stage.id}`));
    },
  });
};

/**
 * The options a set of answers confirms, in catalog order.
 */
const confirmedOptions = (answers: StageAnswers): readonly StageOption[] => {
  return Array.filterMap(CHOICE_STAGES, (stage) => {
    return pipe(answers[stage.id], Filter.fromPredicate(Predicate.isNotUndefined));
  });
};

/**
 * Fails unless every option that crops an image names an image attached to the draft.
 */
const requireAttachedCrops = (answers: StageAnswers, images: ReferenceImages): Result.Result<void, ValidationError> => {
  const isAttached = Array.every(confirmedOptions(answers), (option) => {
    return Predicate.isUndefined(option.crop) || images.isImageTag(option.crop.from);
  });

  if (!isAttached) {
    return Result.fail(invalid('Option crops must name an attached image in the draft referenceMap'));
  }

  return Result.void;
};

/**
 * The answers without those of the stages whose condition no longer holds.
 */
const withoutInapplicable = (answers: StageAnswers) => {
  return Array.reduce(CHOICE_STAGES, answers, (kept: StageAnswers, stage) => {
    if (appliesTo(stage, answers)) {
      return kept;
    }

    return Struct.omit(kept, [stage.id]);
  });
};

/**
 * Confirms answers on top of the draft's answers and returns them: every confirmed stage must be answerable in
 * catalog order and every crop must name an attached image. Answers to stages an earlier change made inapplicable are
 * dropped.
 */
export const requireStageAnswers = (state: QuestionnaireState, confirmed: StageAnswers, images: ReferenceImages) => {
  return Result.gen(function* () {
    const answers = Struct.assign(state.answers, confirmed);

    const answeredStages = Array.filter(CHOICE_STAGES, (stage) => {
      return Predicate.isNotUndefined(confirmed[stage.id]);
    });

    yield* Result.all(
      Array.map(answeredStages, (stage) => {
        return requireConfirmable(stage, {
          ...state,
          answers,
        });
      }),
    );
    yield* requireAttachedCrops(confirmed, images);

    return withoutInapplicable(answers);
  });
};
