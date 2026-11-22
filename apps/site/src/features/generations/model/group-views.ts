import { Schema, Struct } from 'effect';

import { FAVORITE_FIELDS } from '#src/features/generations/model/favorite.ts';
import { GroupCardSchema } from '#src/features/generations/model/gallery-views.ts';
import { PollingGuidanceSchema } from '#src/features/generations/model/generation-views.ts';
import { MemberStatusSchema } from '#src/features/generations/model/group-status.ts';
import { PromptDetailsSchema } from '#src/features/generations/model/prompt-details.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * One member of a generation group as shown on its group page, with its favorite time when it is a favorite and its
 * preview and download once ready; its order is the order of the hydrated page props.
 */
export const GroupItemSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  ...FAVORITE_FIELDS,
  downloadUrl: Schema.optionalKey(Schema.String),
  error: Schema.OptionFromOptionalKey(Schema.String),
  imageUrl: Schema.optionalKey(Schema.String),
  index: Schema.Int,
  status: MemberStatusSchema,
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
  submissionRemaining: Schema.Boolean,
});

/**
 * The group state the bulk tools return to the model, which omits the saved prompt.
 */
export const GroupProgressSchema = GroupStateSchema.mapFields(Struct.omit(['promptDetails']));

/**
 * The tombstone answer of a deleted generation group.
 */
export const GroupDeletionSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  count: Schema.Int,
  deleted: Schema.Literal(true),
  kind: Schema.Literal('bulk'),
  status: Schema.Literal('Deleted'),
  viewUrl: Schema.String,
});
