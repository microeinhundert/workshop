import { Effect, Schema, Struct } from 'effect';

import { GroupRequestCountSchema } from '#src/features/drafts/model/group-request-count.ts';
import { FAVORITE_FIELDS } from '#src/features/generations/model/favorite.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { PollingGuidanceSchema } from '#src/features/generations/model/generation-views.ts';
import { GroupOriginSchema } from '#src/features/generations/model/group-membership.ts';
import { GroupCardSchema } from '#src/features/generations/model/listing-views.ts';
import { PromptDetailsSchema } from '#src/features/generations/model/prompt-details.ts';
import { addressedInput, GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * One member of a generation group as shown on its group page, in creation order: how it joined and, for a repeat, the
 * request id of the generation it repeats, its favorite time when it is a favorite, and its preview and download once
 * ready; its order is the order of the hydrated page props.
 */
export const GroupItemSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  ...FAVORITE_FIELDS,
  downloadUrl: Schema.optionalKey(Schema.String),
  error: Schema.OptionFromOptionalKey(Schema.String),
  imageUrl: Schema.optionalKey(Schema.String),
  index: Schema.Int,
  origin: Schema.optionalKey(GroupOriginSchema),
  repeatOf: Schema.optionalKey(RequestIdSchema),
  status: GenerationStatusSchema,
});

/**
 * An error that occurred while polling one group member, identified by the member's index.
 */
const PollErrorSchema = Schema.Struct({
  index: Schema.Int,
  message: Schema.String,
});

/**
 * State of a generation group's page, including how the browser should keep polling; a poll adds the
 * cursor of the next poll and the members it could not check.
 */
export const GroupStateSchema = Schema.Struct({
  ...GroupCardSchema.fields,
  items: Schema.Array(GroupItemSchema),
  nextPollCursor: Schema.optionalKey(Schema.Int),
  pollErrors: PollErrorSchema.pipe(Schema.Array, Schema.optionalKey),
  polling: PollingGuidanceSchema,
  promptDetails: PromptDetailsSchema,
});

/**
 * The group state the group tools return to the model, which omits the saved prompt.
 */
export const GroupProgressSchema = /* @__PURE__ */ GroupStateSchema.mapFields(/* @__PURE__ */ Struct.omit(['promptDetails']));

/**
 * The group state after a group request submitted its next images, with whether images of the request remain to be
 * submitted by repeating it.
 */
export const GroupSubmissionSchema = /* @__PURE__ */ GroupProgressSchema.mapFields(
  /* @__PURE__ */ Struct.assign({
    submissionRemaining: Schema.Boolean,
  }),
);

/**
 * A request that starts a group of images from a draft, or submits its next images: the group, whose request ID names
 * it and which repeating the request reuses, and how many images it holds.
 */
export const GroupStartRequestSchema = addressedInput({
  count: GroupRequestCountSchema,
});

/**
 * A request to add images to a group: the group, the request ID of the addition, which repeating the request reuses,
 * and how many images it adds.
 */
export const GroupAdditionRequestSchema = addressedInput({
  additionRequestId: RequestIdSchema,
  count: GroupRequestCountSchema,
});

/**
 * A request to check a group's generating members: the group, and the member position the check starts at, the first
 * unless the request names one.
 */
export const GroupPollRequestSchema = addressedInput({
  pollCursor: /* @__PURE__ */ Schema.Natural.pipe(Schema.withDecodingDefaultKey(/* @__PURE__ */ Effect.succeed(0))),
});

/**
 * The tombstone answer of a deleted generation group.
 */
export const GroupDeletionSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  count: Schema.Int,
  deleted: Schema.Literal(true),
  kind: Schema.Literal('group'),
  status: Schema.Literal('Deleted'),
  viewUrl: Schema.String,
});
