import { Schema, Struct } from 'effect';

import { GroupCardSchema } from '@/features/generations/model/gallery-views';
import { PollingGuidanceSchema } from '@/features/generations/model/generation-views';
import { MemberStatusSchema } from '@/features/generations/model/group-status';
import { GenerationRefSchema, withWireRef } from '@/shared/model/identity';
import { PromptDetailsSchema } from '@/shared/model/prompt-details';

/**
 * One member of a generation group as shown on its group page, with its preview and download once ready; its order is
 * the order of the hydrated page props.
 */
export const GroupItemSchema = withWireRef(
  Schema.Struct({
    ...GenerationRefSchema.fields,
    download_url: Schema.optionalKey(Schema.String),
    error: Schema.OptionFromOptionalKey(Schema.String),
    image_url: Schema.optionalKey(Schema.String),
    index: Schema.Int,
    status: MemberStatusSchema,
  }),
);

/**
 * An error that occurred while polling one group member, identified by the member's index.
 */
const PollErrorSchema = Schema.Struct({ index: Schema.Int, message: Schema.String });

/**
 * State of a generation group's page, including how the browser should keep polling; a poll adds the
 * cursor of the next poll and the members it could not check.
 */
export const GroupStateSchema = withWireRef(
  Schema.Struct({
    ...GroupCardSchema.to.fields,
    items: Schema.Array(GroupItemSchema),
    next_poll_cursor: Schema.optionalKey(Schema.Int),
    poll_errors: Schema.optionalKey(Schema.Array(PollErrorSchema)),
    polling: PollingGuidanceSchema,
    prompt_details: PromptDetailsSchema,
    submission_remaining: Schema.Boolean,
  }),
);

/**
 * The group state the bulk tools return to the model, which omits the saved prompt.
 */
export const GroupProgressSchema = withWireRef(GroupStateSchema.to.mapFields(Struct.omit(['prompt_details'])));

/**
 * The tombstone answer of a deleted generation group.
 */
export const GroupDeletionSchema = withWireRef(
  Schema.Struct({
    ...GenerationRefSchema.fields,
    count: Schema.Int,
    deleted: Schema.Literal(true),
    kind: Schema.Literal('bulk'),
    status: Schema.Literal('Deleted'),
    view_url: Schema.String,
  }),
);
