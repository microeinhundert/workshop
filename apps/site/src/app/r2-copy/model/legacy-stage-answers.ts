import { Array, HashMap, Option, Predicate, Record, Result, Schema } from 'effect';

import type { LegacyChoices } from '#src/app/r2-copy/model/legacy-records.ts';
import { referenceImagesOf, type ReferenceSet } from '#src/features/drafts/model/reference-images.ts';
import { type ChoiceStageId, type StageAnswers, StageAnswersSchema } from '#src/features/drafts/model/stage-answers.ts';
import { requireStageAnswers } from '#src/features/drafts/model/stage-progress.ts';

/**
 * The stage IDs of the R2 layout's questionnaire record and the catalog stage each maps to; `review_and_generate`
 * recorded no option and maps to none.
 */
const CATALOG_STAGES = HashMap.fromIterable<string, ChoiceStageId>([
  ['accessories', 'accessories'],
  ['bulk_count', 'groupCount'],
  ['clothing', 'clothing'],
  ['expression', 'expression'],
  ['framing', 'framing'],
  ['gaze', 'gaze'],
  ['hair_drape', 'hairDrape'],
  ['hairstyle', 'hairstyle'],
  ['lighting', 'lighting'],
  ['operation', 'operation'],
  ['placement', 'placement'],
  ['pose', 'pose'],
  ['target', 'target'],
]);

/**
 * The final stage of the R2 layout's questionnaire, which confirmed no option.
 */
const FINAL_LEGACY_STAGE = 'review_and_generate';

/**
 * The questionnaire record the R2 layout kept in `choices.workflow` (schemaVersion 2): the option confirmed for each
 * stage by its snake_case stage ID, the stage asked next and, for a group request, the number of images.
 */
const LegacyWorkflowSchema = Schema.Struct({
  bulkCount: Schema.optionalKey(Schema.Unknown),
  confirmed: Schema.Record(Schema.String, Schema.Unknown),
  nextStage: Schema.optionalKey(Schema.String),
  schemaVersion: Schema.Literal(2),
}).pipe(
  Schema.encodeKeys({
    bulkCount: 'bulk_count',
  }),
);

/**
 * The questionnaire record of the R2 layout.
 */
type LegacyWorkflow = typeof LegacyWorkflowSchema.Type;

/**
 * Decodes a questionnaire record, failing with why it is not a schemaVersion 2 record.
 */
const decodeWorkflow = Schema.decodeUnknownResult(LegacyWorkflowSchema);

/**
 * Decodes stage answers, failing with why an answer does not fit its stage.
 */
const decodeAnswers = Schema.decodeUnknownResult(StageAnswersSchema);

/**
 * What the answers are checked against: the draft's or input's attached images.
 */
type Questionnaire = ReferenceSet;

/**
 * Converted stage answers and what the conversion could not carry over, each as one sentence for the copy report.
 */
export interface ConvertedAnswers {
  readonly answers: StageAnswers;
  readonly issues: readonly string[];
}

/**
 * Answers that convert nothing, with the reason.
 */
const unconverted = (issue: string): ConvertedAnswers => {
  return {
    answers: {},
    issues: [issue],
  };
};

/**
 * Whether the confirmed hair is visible at shoulder length or longer: the R2 questionnaire asked how it falls exactly
 * then, so it confirmed a hair drape or asks for one next.
 */
const hasLongVisibleHair = (workflow: LegacyWorkflow) => {
  return Record.has(workflow.confirmed, 'hair_drape') || workflow.nextStage === 'hair_drape';
};

/**
 * The fields a catalog stage's answer adds to the confirmed option: whether the hair is long for the hairstyle, the
 * number of images for the group count.
 */
const stageFields = (stage: ChoiceStageId, workflow: LegacyWorkflow) => {
  if (stage === 'hairstyle') {
    return {
      hasLongVisibleHair: hasLongVisibleHair(workflow),
    };
  }

  if (stage === 'groupCount') {
    return {
      count: workflow.bulkCount,
    };
  }

  return {};
};

/**
 * The answer one confirmed option gives its catalog stage, or the R2 stage ID with the reason when the stage has no
 * counterpart in the catalog or the option does not fit it.
 */
const stageAnswer = (workflow: LegacyWorkflow, [legacyStage, option]: readonly [string, unknown]): Result.Result<StageAnswers, string> => {
  const stage = HashMap.get(CATALOG_STAGES, legacyStage);

  if (Option.isNone(stage)) {
    return Result.fail(`${legacyStage} (the stage catalog has no such stage)`);
  }

  if (!Predicate.isReadonlyObject(option)) {
    return Result.fail(`${legacyStage} (its option is not an object)`);
  }

  const answer = decodeAnswers({
    [stage.value]: {
      ...option,
      ...stageFields(stage.value, workflow),
    },
  });

  return Result.mapError(answer, (decodeError) => {
    return `${legacyStage} (${decodeError.message})`;
  });
};

/**
 * The stages a questionnaire record confirmed that carry an answer, by their R2 stage ID.
 */
const answeredStages = (workflow: LegacyWorkflow) => {
  return Array.filter(Record.toEntries(workflow.confirmed), ([legacyStage]) => {
    return legacyStage !== FINAL_LEGACY_STAGE;
  });
};

/**
 * Converts every confirmed option that fits its catalog stage, and names the stages that did not with the reason.
 */
const catalogAnswers = (workflow: LegacyWorkflow) => {
  const [converted, dropped] = Array.partition(answeredStages(workflow), (entry) => {
    return stageAnswer(workflow, entry);
  });

  return {
    answers: Array.reduce(converted, {}, (answers: StageAnswers, answer) => {
      return {
        ...answers,
        ...answer,
      };
    }),
    dropped,
  };
};

/**
 * The issue naming the confirmed stages whose option did not convert, each with the reason, or none when every one
 * did.
 */
const droppedIssues = (dropped: readonly string[]) => {
  if (Array.isReadonlyArrayEmpty(dropped)) {
    return [];
  }

  return [`Confirmed stages without a catalog answer were dropped: ${Array.join(dropped, '; ')}`];
};

/**
 * Converts a questionnaire record into stage answers that the stage catalog accepts for the attached images; when
 * the catalog refuses them, no answer is kept, so the questionnaire starts over.
 */
const workflowAnswers = (workflow: LegacyWorkflow, questionnaire: Questionnaire): ConvertedAnswers => {
  const { answers, dropped } = catalogAnswers(workflow);

  const accepted = requireStageAnswers(
    {
      ...questionnaire,
      answers: {},
    },
    answers,
    referenceImagesOf(questionnaire),
  );

  return Result.match(accepted, {
    onFailure: (refusal) => {
      return unconverted(`The confirmed answers do not fit the stage catalog, so none were kept: ${refusal.message}`);
    },
    onSuccess: (catalogAccepted) => {
      return {
        answers: catalogAccepted,
        issues: droppedIssues(dropped),
      };
    },
  });
};

/**
 * Converts a questionnaire record into stage answers, or keeps none and names why when it is not a schemaVersion 2
 * record.
 */
const recordAnswers = (record: Schema.Json, questionnaire: Questionnaire): ConvertedAnswers => {
  return Result.match(decodeWorkflow(record), {
    onFailure: (error) => {
      return unconverted(`Its choices.workflow is not a schemaVersion 2 questionnaire record, so no answer was kept: ${error.message}`);
    },
    onSuccess: (workflow) => {
      return workflowAnswers(workflow, questionnaire);
    },
  });
};

/**
 * Converts the R2 layout's free-form choices into typed stage answers. Only the options confirmed in a schemaVersion
 * 2 `workflow` record are answers; the other choices were defaults or notes and convert to nothing. Each confirmed
 * option converts on its own, and any that does not fit its stage is dropped and named; when the stage catalog
 * refuses the converted answers for the attached images, none are kept.
 */
export const stageAnswersOf = (choices: LegacyChoices, questionnaire: Questionnaire): ConvertedAnswers => {
  return Option.match(Record.get(choices, 'workflow'), {
    onNone: (): ConvertedAnswers => {
      return {
        answers: {},
        issues: [],
      };
    },
    onSome: (record) => {
      return recordAnswers(record, questionnaire);
    },
  });
};
