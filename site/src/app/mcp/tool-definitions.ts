import { Context, Schema } from 'effect';
import { Tool } from 'effect/ai';

import { AuthenticationError } from '@/app/http/errors';
import { OutfitSchema } from '@/features/drafts/model/composition-settings';
import { DraftReadSummarySchema, DraftViewSchema, StudioOverviewSchema } from '@/features/drafts/model/draft-views';
import { LayoutRowSchema } from '@/features/drafts/model/layout-row';
import { ImageRoleSchema } from '@/features/drafts/model/reference-set';
import { GalleryPageSchema, HistoryPageSchema } from '@/features/generations/model/gallery-views';
import { MAX_GROUP_COUNT } from '@/features/generations/model/generation-group';
import { GenerationDeletionSchema, PollOutcomeSchema, StoredResultSchema, SubmittedGenerationSummarySchema } from '@/features/generations/model/generation-views';
import { GroupDeletionSchema, GroupProgressSchema } from '@/features/generations/model/group-views';
import { MAX_POLL_WAIT_SECONDS } from '@/features/generations/model/polling-policy';
import { ResultChunkSchema } from '@/features/results/model/result-views';
import { StudioFailureSchema } from '@/shared/model/errors';
import { GenerationAddressSchema } from '@/shared/model/identity';
import { ResolutionSchema } from '@/shared/model/image-provider';

/**
 * Shorthand for an optional struct key, which keeps the parameter schemas below readable.
 */
const optional = Schema.optionalKey;

/**
 * Every failure a tool reports to the model: the Studio's own failures and a missing sign-in.
 */
const ToolFailureSchema = Schema.Union([StudioFailureSchema, AuthenticationError]);

/**
 * Hints shared by every Studio tool: it works on the user's own Studio, never on the open world, adds rather
 * than destroys, and publishes a closed input schema whose extra properties fail decoding.
 */
const STUDIO_TOOL = Context.make(Tool.Destructive, false).pipe(Context.add(Tool.OpenWorld, false), Context.add(Tool.Strict, true));

/**
 * Hints of a tool that only reads the user's Studio.
 */
const READING_TOOL = STUDIO_TOOL.pipe(Context.add(Tool.Readonly, true));

/**
 * Hints of a tool that deletes saved data; repeating the call deletes nothing more.
 */
const DELETING_TOOL = STUDIO_TOOL.pipe(Context.add(Tool.Destructive, true), Context.add(Tool.Idempotent, true));

/**
 * Hints of a tool that submits paid work to the external image provider.
 */
const PROVIDER_TOOL = STUDIO_TOOL.pipe(Context.add(Tool.OpenWorld, true));

/**
 * Input fields that name the draft and slot an attachment goes to, in the order the published schema requires them.
 */
const ATTACHMENT_TARGET_FIELDS = { draft_id: Schema.String, role: ImageRoleSchema };

/**
 * Optional input fields of a named reference attachment.
 */
const REFERENCE_FIELDS = { purpose: optional(Schema.String), reference_key: optional(Schema.String) };

/**
 * An integer schema limited to an inclusive range.
 */
const boundedInteger = (minimum: number, maximum: number) => {
  return Schema.Int.check(Schema.isBetween({ maximum, minimum }));
};

/**
 * The native file reference the ChatGPT host passes for an uploaded image.
 */
const NativeFileSchema = Schema.Struct({
  download_url: Schema.String,
  file_id: Schema.String,
  file_name: optional(Schema.String),
  mime_type: optional(Schema.String),
});

/**
 * The attachment input as decoded: `file` stays loose and optional so the adapter can report a precise diagnostic
 * for a missing or malformed native file, while the published schema tells hosts to send a native file reference.
 */
export const AttachImageInputSchema = Schema.Struct({ ...ATTACHMENT_TARGET_FIELDS, file: optional(Schema.Json), ...REFERENCE_FIELDS });

/**
 * Reads connection and composition status, optionally focused on one draft.
 */
export const ComposeOpen = Tool.make('compose_open', {
  description: 'Read connection and composition status for the conversational workflow',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ draft_id: optional(Schema.String) }),
  success: StudioOverviewSchema,
}).annotateMerge(READING_TOOL);

/**
 * Reads the BFL connection status and the saved compositions.
 */
export const ComposeStatus = Tool.make('compose_status', {
  description: 'Read BFL connection status and saved compositions',
  failure: ToolFailureSchema,
  success: StudioOverviewSchema,
}).annotateMerge(READING_TOOL);

/**
 * Creates an empty draft.
 */
export const ComposeCreate = Tool.make('compose_create', {
  description: 'Create an empty composition draft',
  failure: ToolFailureSchema,
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Lists the saved generations of every draft.
 */
export const ComposeGenerations = Tool.make('compose_generations', {
  description: 'List saved generations across all of the signed-in user’s drafts, with pagination and private preview links. Does not generate or charge.',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ cursor: optional(Schema.String) }),
  success: GalleryPageSchema,
}).annotateMerge(READING_TOOL);

/**
 * Deletes one generation's saved image and history entry.
 */
export const ComposeDeleteGeneration = Tool.make('compose_delete_generation', {
  description:
    'Delete one generation’s saved image and history entry. Preserves drafts and reference images. Keeps a minimal deletion marker to prevent request-ID reuse. Does not cancel BFL jobs or refund charges. Use only when the user requests deletion of the selected generation.',
  failure: ToolFailureSchema,
  parameters: GenerationAddressSchema,
  success: GenerationDeletionSchema,
}).annotateMerge(DELETING_TOOL);

/**
 * Reads a draft with its reference images, which reach the model as image content.
 */
export const ComposeRead = Tool.make('compose_read', {
  description: 'Read a composition including all saved reference images and reference_map, mapping each key/purpose to its exact prompt tag and image number',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ draft_id: Schema.String }),
  success: DraftReadSummarySchema,
}).annotateMerge(READING_TOOL);

/**
 * Attaches a chat photo through the host's native file input.
 */
export const ComposeAttachImage = Tool.make('compose_attach_image', {
  description:
    'Attach a user-uploaded chat photo to an existing draft as scene, person or an optional named reference (role reference, reference_key and purpose) using the native file input. Downloads and stores JPEG/PNG bytes, returns saved image ID and dimensions. Never generates or charges.',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ ...ATTACHMENT_TARGET_FIELDS, file: NativeFileSchema, ...REFERENCE_FIELDS }),
  success: DraftViewSchema,
})
  .annotateMerge(STUDIO_TOOL)
  .annotate(Tool.Meta, { 'openai/fileParams': ['file'] });

/**
 * Detaches one optional named reference from a draft.
 */
export const ComposeRemoveReference = Tool.make('compose_remove_reference', {
  description:
    'Detach one optional named reference from the current draft. Preserves scene/person, old versions and shared image assets. Rebuild the complete prompt and boxes using the returned reference_map before generation. Does not generate or charge.',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ draft_id: Schema.String, reference_key: Schema.String }),
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Saves creative choices, the output resolution and the final prompt of a draft.
 */
export const ComposeUpdate = Tool.make('compose_update', {
  description: 'Save creative choices, output resolution and a complete final-image prompt; does not generate',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({
    boxes: optional(Schema.Array(LayoutRowSchema)),
    choices: optional(Schema.JsonObject),
    draft_id: Schema.String,
    outfits: optional(Schema.Array(OutfitSchema)),
    prompt: optional(Schema.String),
    resolution: optional(ResolutionSchema),
  }),
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Lists the saved generations of one draft.
 */
export const ComposeHistory = Tool.make('compose_history', {
  description: 'List saved generations of a draft with request IDs and lineage; use these IDs to select any version for prompt revision',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ cursor: optional(Schema.String), draft_id: Schema.String }),
  success: HistoryPageSchema,
}).annotateMerge(READING_TOOL);

/**
 * Prepares a fresh-version draft from a completed version.
 */
export const ComposeEdit = Tool.make('compose_edit', {
  description:
    'Prepare a fresh-version draft from a completed version’s saved prompt and original uploaded scene/person references. Never uses the generated output as an input. Revise the complete prompt and boxes with compose_update before compose_generate. Does not generate or charge.',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ draft_id: Schema.String, instruction: Schema.String, source_request_id: Schema.String }),
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Submits one paid generation.
 */
export const ComposeGenerate = Tool.make('compose_generate', {
  description: 'Submit one paid FLUX 3 Image generation for this draft. Never retry with a different request_id after an uncertain response.',
  failure: ToolFailureSchema,
  parameters: GenerationAddressSchema,
  success: SubmittedGenerationSummarySchema,
}).annotateMerge(PROVIDER_TOOL);

/**
 * Links the private preview page of a finished generation.
 */
export const ComposeResult = Tool.make('compose_result', {
  description: 'Get the private Studio image preview page (result.view_url) and download link for a completed image; return the view_url to the user. No new generation',
  failure: ToolFailureSchema,
  parameters: GenerationAddressSchema,
  success: StoredResultSchema,
}).annotateMerge(READING_TOOL);

/**
 * Recovers a stored image in bounded chunks.
 */
export const ComposeResultChunk = Tool.make('compose_result_chunk', {
  description: 'Recover a stored image in bounded 48 KiB chunks when direct download is unavailable. Reassemble locally; do not print the data.',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ ...GenerationAddressSchema.fields, offset: Schema.Natural }),
  success: ResultChunkSchema,
}).annotateMerge(READING_TOOL);

/**
 * Polls one submitted generation, optionally waiting for it to settle.
 */
export const ComposePoll = Tool.make('compose_poll', {
  description:
    'Poll an existing generation without submitting a new one. Set wait_seconds:20 to check periodically for up to 20 seconds. When polling.continue_polling is true, automatically call compose_poll again with the SAME IDs until Ready or a terminal failure; do not ask the user to refresh. At Ready, call compose_result and deliver its view_url.',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ ...GenerationAddressSchema.fields, wait_seconds: optional(boundedInteger(0, MAX_POLL_WAIT_SECONDS)) }),
  success: PollOutcomeSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Submits the next members of a paid generation group.
 */
export const ComposeGenerateBulk = Tool.make('compose_generate_bulk', {
  description:
    'Submit a user-requested group of 1–50 paid BFL images using one frozen draft snapshot. Starts at most three unsubmitted members per call. When submission_remaining is true, call again with the SAME draft_id, request_id and count. Each member has a stable ID; never replace a group ID after an uncertain response. Count is required from the user; each image may incur a BFL charge.',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ ...GenerationAddressSchema.fields, count: boundedInteger(1, MAX_GROUP_COUNT) }),
  success: GroupProgressSchema,
}).annotateMerge(PROVIDER_TOOL);

/**
 * Reads a saved generation group without contacting the provider.
 */
export const ComposeBulkStatus = Tool.make('compose_bulk_status', {
  description: 'Read one saved generation group, progress counts and ordered member IDs without contacting BFL or submitting anything. Returns its single Studio group detail URL.',
  failure: ToolFailureSchema,
  parameters: GenerationAddressSchema,
  success: GroupProgressSchema,
}).annotateMerge(READING_TOOL);

/**
 * Deletes a generation group with all its members.
 */
export const ComposeDeleteBulk = Tool.make('compose_delete_bulk', {
  description:
    'Delete a user-selected generation group and all its saved member images/history. Reserves all member IDs, including unsubmitted slots, to prevent future submission on retry. Does not cancel or refund provider jobs. Preserves drafts/references.',
  failure: ToolFailureSchema,
  parameters: GenerationAddressSchema,
  success: GroupDeletionSchema,
}).annotateMerge(DELETING_TOOL);

/**
 * Checks the submitted members of a generation group.
 */
export const ComposePollBulk = Tool.make('compose_poll_bulk', {
  description:
    'Check up to three already-submitted members of a group. Never submits or charges. Continue with next_poll_cursor while polling.continue_polling is true. Queued slots require compose_generate_bulk with the original count and IDs. Deliver the group view_url.',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({ ...GenerationAddressSchema.fields, poll_cursor: optional(boundedInteger(0, MAX_GROUP_COUNT - 1)) }),
  success: GroupProgressSchema,
}).annotateMerge(STUDIO_TOOL);
