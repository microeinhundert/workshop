import { Schema, Struct } from 'effect';

import { FAVORITE_FIELDS } from '#src/features/generations/model/favorite.ts';
import { GroupCardSchema } from '#src/features/generations/model/gallery-views.ts';
import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { PollingGuidanceSchema } from '#src/features/generations/model/generation-views.ts';
import { GroupOriginSchema } from '#src/features/generations/model/group-membership.ts';
import { MAX_GROUP_REQUEST_COUNT } from '#src/features/generations/model/group-request.ts';
import { PromptDetailsSchema } from '#src/features/generations/model/prompt-details.ts';
import { addressedInput, GenerationRefSchema, IdentifierSchema } from '#src/shared/model/identifiers.ts';

/**
 * How many images a group request adds: a whole number from one to the request limit.
 */
export const GroupRequestCountSchema = Schema.Int.check(
  Schema.isBetween({
    maximum: MAX_GROUP_REQUEST_COUNT,
    minimum: 1,
  }),
);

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
  repeatOf: Schema.optionalKey(IdentifierSchema),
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
  pollErrors: Schema.optionalKey(Schema.Array(PollErrorSchema)),
  polling: PollingGuidanceSchema,
  promptDetails: PromptDetailsSchema,
});

/**
 * The group state the group tools return to the model, which omits the saved prompt.
 */
export const GroupProgressSchema = GroupStateSchema.mapFields(Struct.omit(['promptDetails']));

/**
 * The group state after a group request submitted its next images, with whether images of the request remain to be
 * submitted by repeating it.
 */
export const GroupSubmissionSchema = GroupProgressSchema.mapFields(
  Struct.assign({
    submissionRemaining: Schema.Boolean,
  }),
);

/**
 * A request to add images to a group: the group, the request ID of the addition, which repeating the request reuses,
 * and how many images it adds.
 */
export const GroupAdditionSchema = addressedInput({
  additionRequestId: IdentifierSchema,
  count: GroupRequestCountSchema,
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
