import { Result, Schema, Struct } from 'effect';

import { Composition, CompositionChangesSchema } from '#src/features/drafts/model/composition.ts';
import { ReferenceKeySchema, ReferenceMapEntrySchema } from '#src/features/drafts/model/reference-images.ts';
import { StageIdSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { awaitingOf, AwaitingSchema } from '#src/features/drafts/model/stage-turn.ts';
import { requireSubmissionPlan } from '#src/features/drafts/model/submission-plan.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { ImageReferenceSchema } from '#src/shared/model/images.ts';
import { sceneCreditField, SceneCreditSchema } from '#src/shared/model/scene-credit.ts';

/**
 * Fields of a draft as the draft tools answer it: its stored fields plus its reference map, the questionnaire stage
 * it asks next and what the draft waits for, which the stage catalog, the saved mode and the submitted request
 * derive and no client sets.
 */
const DRAFT_FIELDS = {
  ...Struct.omit(Composition.fields, ['claimedAt']),
  awaiting: AwaitingSchema,
  nextStage: StageIdSchema,
  planReady: Schema.Boolean,
  referenceMap: Schema.Array(ReferenceMapEntrySchema),
  sceneCredit: Schema.optionalKey(SceneCreditSchema),
};

/**
 * A saved draft with its reference map.
 */
export const DraftViewSchema = Schema.Struct(DRAFT_FIELDS);

/**
 * The draft a call addresses, by its id.
 */
export const DraftAddressSchema = Schema.Struct({
  draftId: DraftIdSchema,
});

/**
 * The answer to deleting a draft: its id and that it is deleted.
 */
export const DraftDeletionSchema = Schema.Struct({
  ...DraftAddressSchema.fields,
  deleted: Schema.Literal(true),
});

/**
 * A request to detach an optional named reference from a draft: the draft, and the key of the reference.
 */
export const ReferenceRemovalSchema = /* @__PURE__ */ DraftAddressSchema.mapFields(
  /* @__PURE__ */ Struct.assign({
    referenceKey: ReferenceKeySchema,
  }),
);

/**
 * A request for the upload of an optional named reference: the draft, the key the reference is saved under and what
 * it is for.
 */
export const ReferenceRequestSchema = /* @__PURE__ */ ReferenceRemovalSchema.mapFields(
  /* @__PURE__ */ Struct.assign({
    purpose: Schema.String,
  }),
);

/**
 * A request to revise a draft: the changes to its answers, layout, outfits, prompt and resolution, and the draft they
 * apply to.
 */
export const DraftRevisionSchema = /* @__PURE__ */ CompositionChangesSchema.mapFields(/* @__PURE__ */ Struct.assign(DraftAddressSchema.fields));

/**
 * A reference image of a read draft together with its bytes, which travel as base64.
 */
const DraftImageSchema = Schema.Struct({
  ...ImageReferenceSchema.fields,
  data: Schema.Uint8ArrayFromBase64,
  mime: Schema.String,
});

/**
 * A read draft with every reference image and its bytes, keyed by slot.
 */
export const DraftReadSchema = Schema.Struct({
  ...DRAFT_FIELDS,
  images: Schema.Record(Schema.String, DraftImageSchema),
});

/**
 * A read draft as the model sees it in text: the reference images without their bytes, which travel as image
 * content instead.
 */
export const DraftReadSummarySchema = Schema.Struct({
  ...DRAFT_FIELDS,
  images: Schema.Record(Schema.String, ImageReferenceSchema),
});

/**
 * The stored fields of a draft as plain data together with its reference map, next stage and what it waits for,
 * the view every draft operation returns.
 */
export const draftView = (composition: Composition) => {
  return {
    ...Struct.pick(composition, Struct.keys(Struct.omit(Composition.fields, ['claimedAt']))),
    awaiting: awaitingOf(composition),
    nextStage: composition.nextStage,
    planReady: Result.isSuccess(requireSubmissionPlan(composition)),
    referenceMap: composition.referenceImages.mapping(),
    ...sceneCreditField(composition.scene),
  };
};
