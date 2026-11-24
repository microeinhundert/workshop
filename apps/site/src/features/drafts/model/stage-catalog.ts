import { Schema, Struct } from 'effect';

import { GENERATION_MODE_OPTIONS } from '#src/features/drafts/model/generation-mode.ts';
import { OperationSchema, STAGE_ANSWER_FIELDS } from '#src/features/drafts/model/stage-answers.ts';
import { StageOptionSchema } from '#src/features/drafts/model/stage-option.ts';

/**
 * The stages answered by attaching an image, in the order they are asked; each is named for the image role it fills.
 */
const UploadStageIdSchema = Schema.Literals(['scene', 'person']);

/**
 * The stages answered by selecting an option; each is named for the key of its answer.
 */
const ChoiceStageIdSchema = Schema.Literals(Struct.keys(STAGE_ANSWER_FIELDS));

/**
 * The last stage, reached once every stage that applies is answered: the draft is prepared and submitted.
 */
const FinalStageIdSchema = Schema.Literal('reviewAndGenerate');

/**
 * The ID of the last stage, reached once every stage that applies is answered.
 */
export const FINAL_STAGE = FinalStageIdSchema.literal;

/**
 * The ID of any stage of the questionnaire.
 */
export const StageIdSchema = Schema.Union([UploadStageIdSchema, ChoiceStageIdSchema, FinalStageIdSchema]);

/**
 * The ID of any stage of the questionnaire.
 */
export type StageId = typeof StageIdSchema.Type;

/**
 * When a conditional stage applies: once the operation stage chose the given operation, or once the hairstyle stage
 * confirmed hair visible at shoulder length or longer.
 */
export const StageConditionSchema = Schema.TaggedUnion({
  LongVisibleHair: {},
  OperationChosen: {
    operation: OperationSchema,
  },
});

/**
 * When a conditional stage applies.
 */
export type StageCondition = typeof StageConditionSchema.Type;

/**
 * One stage of the questionnaire: an image upload, a choice the user selects (optional ones are asked only when
 * the user wants them, conditional ones only when their condition holds) or the final preparation and submission.
 * Its guidance says what the stage settles and what its options cover; fixed options and their default are
 * published when the stage has them, while creative options are written for the user's images.
 */
export const StageDefinitionSchema = Schema.TaggedUnion({
  Choice: {
    condition: Schema.optionalKey(StageConditionSchema),
    defaultOptionId: Schema.optionalKey(StageOptionSchema.fields.id),
    guidance: Schema.String,
    id: ChoiceStageIdSchema,
    isOptional: Schema.Boolean,
    options: Schema.optionalKey(Schema.Array(StageOptionSchema)),
  },
  Final: {
    guidance: Schema.String,
    id: FinalStageIdSchema,
  },
  Upload: {
    guidance: Schema.String,
    id: UploadStageIdSchema,
  },
});

/**
 * One stage of the questionnaire.
 */
export type StageDefinition = typeof StageDefinitionSchema.Type;

/**
 * The stage catalog: every stage of the questionnaire, in the order they are asked. It is the single source of truth
 * for which stage comes next, which answers a draft accepts and what each stage asks.
 */
export const STAGE_CATALOG: readonly StageDefinition[] = [
  StageDefinitionSchema.cases.Upload.make({
    guidance: 'Ask for the scene photo through the native chat attachment and attach it as the scene.',
    id: 'scene',
  }),
  StageDefinitionSchema.cases.Upload.make({
    guidance: 'Ask for the photo of the person to place and attach it as the person, to the same draft.',
    id: 'person',
  }),
  StageDefinitionSchema.cases.Choice.make({
    defaultOptionId: 'walk_through',
    guidance:
      'Ask only when both images are saved and generationMode is still unanswered. Retain an already saved mode on reads/resumes; save a valid pending selection once instead of asking again. Use exactly these three options and their descriptions. Do not add Choose for me or Custom. Selecting verification authorizes up to five additional paid correction attempts for this composition request.',
    id: 'generationMode',
    isOptional: false,
    options: GENERATION_MODE_OPTIONS,
  }),
  StageDefinitionSchema.cases.Choice.make({
    guidance: 'Replace a person in the scene, or add the person to it. Ask the user in walk-through modes; in Surprise me choose from the actual scene and stated preferences.',
    id: 'operation',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    condition: StageConditionSchema.cases.OperationChosen.make({
      operation: 'replace',
    }),
    guidance:
      'The scene person to replace: one option per visible candidate, described by what tells them apart, with a crop of the scene around them. Once confirmed, measure the face of that person for faceBbox yourself.',
    id: 'target',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    condition: StageConditionSchema.cases.OperationChosen.make({
      operation: 'add',
    }),
    guidance: 'Where the person joins the scene, such as left foreground or near the existing group; never ask for coordinates.',
    id: 'placement',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    guidance: 'Up to four distinct, feasible poses for the actual scene and target, plus the scene or reference pose when distinct (references/pose-recommendations.md).',
    id: 'pose',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    guidance: 'The reference outfit, the scene outfit when relevant, any uploaded outfit reference and three distinct scene-appropriate outfits with color, cut, fabric and shoes.',
    id: 'clothing',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    guidance: 'The reference hairstyle and at least two visible styles, keeping identity-relevant color and texture. Record whether the chosen hair is visible at shoulder length or longer.',
    id: 'hairstyle',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    condition: StageConditionSchema.cases.LongVisibleHair.make({}),
    guidance: 'Up to six feasible ways the confirmed hair falls with the chosen pose, outfit and scene (references/hair-fall-recommendations.md); record the route and endpoints in details.',
    id: 'hairDrape',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    guidance: 'The reference expression, neutral, a gentle smile or thoughtful.',
    id: 'expression',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    guidance: 'The reference gaze, toward the camera, slightly off camera or into the scene.',
    id: 'gaze',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    guidance: 'No accessories, the scene or reference accessories when relevant, or one suggested accessory, so props never transfer from the reference unasked.',
    id: 'accessories',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    guidance: "Match the scene's perspective and composition, or make the person slightly more prominent; never change the canvas or aspect ratio.",
    id: 'framing',
    isOptional: false,
  }),
  StageDefinitionSchema.cases.Choice.make({
    guidance: 'Lighting or mood, only when the user asks for it or the scene lighting is inconsistent.',
    id: 'lighting',
    isOptional: true,
  }),
  StageDefinitionSchema.cases.Choice.make({
    guidance: 'How many images to generate, only when the user asked for several without a number: counts such as 2, 4, 6, 8 and 10, without Choose for me.',
    id: 'groupCount',
    isOptional: true,
  }),
  StageDefinitionSchema.cases.Final.make({
    guidance: 'Save the complete prompt and measured boxes, verify the draft and the BFL connection, then submit in the same turn without asking for confirmation.',
    id: FINAL_STAGE,
  }),
];

/**
 * The stage catalog as the stage catalog tool answers it.
 */
export const StageCatalogSchema = Schema.Struct({
  stages: Schema.Array(StageDefinitionSchema),
});
