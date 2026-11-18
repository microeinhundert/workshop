import { Schema, Struct } from 'effect';

import { MemberStatusSchema } from '@/features/generations/model/bulk-generation';
import { BulkCardSchema } from '@/features/generations/model/gallery-views';
import { PollingGuidanceSchema } from '@/features/generations/model/generation-views';
import { PromptDetailsSchema } from '@/shared/model/view-models';

/**
 * Fields identifying a group member and its preview; their order is the order of the hydrated page props.
 */
const MEMBER_FIELDS = {
  draft_id: Schema.String,
  image_url: Schema.optionalKey(Schema.String),
  request_id: Schema.String,
  status: MemberStatusSchema,
};

/**
 * One member of a bulk generation as shown on its group page, with its preview and download once ready.
 */
export const GroupItemSchema = Schema.Struct({
  ...MEMBER_FIELDS,
  download_url: Schema.optionalKey(Schema.String),
  error: Schema.NullOr(Schema.String),
  index: Schema.Int,
});

/**
 * An error that occurred while polling one bulk member, identified by the member's index.
 */
const PollErrorSchema = Schema.Struct({ index: Schema.Int, message: Schema.String });

/**
 * State of a bulk generation's group page, including how the browser should keep polling; a poll adds the
 * cursor of the next poll and the members it could not check.
 */
export const GroupStateSchema = Schema.Struct({
  ...BulkCardSchema.fields,
  items: Schema.Array(GroupItemSchema),
  next_poll_cursor: Schema.optionalKey(Schema.Int),
  poll_errors: Schema.optionalKey(Schema.Array(PollErrorSchema)),
  polling: PollingGuidanceSchema,
  prompt_details: PromptDetailsSchema,
  submission_remaining: Schema.Boolean,
});

/**
 * The group state the bulk tools return to the model, which omits the saved prompt.
 */
export const GroupProgressSchema = GroupStateSchema.mapFields(Struct.omit(['prompt_details']));

/**
 * The tombstone answer of a deleted bulk generation.
 */
export const BulkDeletionSchema = Schema.Struct({
  count: Schema.Int,
  deleted: Schema.Literal(true),
  draft_id: Schema.String,
  kind: Schema.Literal('bulk'),
  request_id: Schema.String,
  status: Schema.Literal('Deleted'),
  view_url: Schema.String,
});
