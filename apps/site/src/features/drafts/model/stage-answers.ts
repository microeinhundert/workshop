import { Schema, Struct } from 'effect';

import { GenerationModeAnswerSchema } from '#src/features/drafts/model/generation-mode.ts';
import { GroupRequestCountSchema } from '#src/features/drafts/model/group-request-count.ts';
import { StageOptionSchema } from '#src/features/drafts/model/stage-option.ts';

/**
 * How the person enters the scene: replacing a scene person or added to the scene.
 */
export const OperationSchema = Schema.Literals(['replace', 'add']);

/**
 * How the person enters the scene.
 */
export type Operation = typeof OperationSchema.Type;

/**
 * The confirmed answer of the operation stage, whose option ID is the operation itself.
 */
const OperationAnswerSchema = StageOptionSchema.mapFields(
  Struct.assign({
    id: OperationSchema,
  }),
);

/**
 * The confirmed answer of the hairstyle stage, which also records whether the chosen hair is visible at shoulder
 * length or longer, so how it falls is asked next.
 */
const HairstyleAnswerSchema = StageOptionSchema.mapFields(
  Struct.assign({
    hasLongVisibleHair: Schema.Boolean,
  }),
);

/**
 * The confirmed answer of the group-count stage, which records the number of images the selected option stands for.
 */
const GroupCountAnswerSchema = StageOptionSchema.mapFields(
  Struct.assign({
    count: GroupRequestCountSchema,
  }),
);

/**
 * The stages answered by selecting an option; each is named for the key of its answer, which `STAGE_ANSWER_FIELDS`
 * must hold exactly.
 */
export const ChoiceStageIdSchema = Schema.Literals(['accessories', 'clothing', 'expression', 'framing', 'gaze', 'generationMode', 'groupCount', 'hairDrape', 'hairstyle', 'lighting', 'operation', 'placement', 'pose', 'target']);

/**
 * The confirmed answer of every choice stage, by stage ID: the option the user selected, with the fields the stage
 * adds to it. The stage catalog orders these stages and states when each applies.
 */
export const STAGE_ANSWER_FIELDS = {
  accessories: StageOptionSchema,
  clothing: StageOptionSchema,
  expression: StageOptionSchema,
  framing: StageOptionSchema,
  gaze: StageOptionSchema,
  generationMode: GenerationModeAnswerSchema,
  groupCount: GroupCountAnswerSchema,
  hairDrape: StageOptionSchema,
  hairstyle: HairstyleAnswerSchema,
  lighting: StageOptionSchema,
  operation: OperationAnswerSchema,
  placement: StageOptionSchema,
  pose: StageOptionSchema,
  target: StageOptionSchema,
} as const satisfies { readonly [Id in typeof ChoiceStageIdSchema.Type]: Schema.Top };

/**
 * The confirmed answers of a draft, by choice stage; a stage without an answer is absent.
 */
export const StageAnswersSchema = Schema.Struct(Struct.map(STAGE_ANSWER_FIELDS, Schema.optionalKey));

/**
 * The confirmed answers of a draft, by choice stage.
 */
export type StageAnswers = typeof StageAnswersSchema.Type;
