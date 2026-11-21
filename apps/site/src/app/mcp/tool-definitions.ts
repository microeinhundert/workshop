import { Context, Effect, Schema, Struct } from 'effect';
import { Tool } from 'effect/ai';

import { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import { attachmentRequest } from '#src/features/drafts/model/attachment-request.ts';
import { CompositionChangesSchema } from '#src/features/drafts/model/composition.ts';
import { DraftReadSummarySchema, DraftViewSchema } from '#src/features/drafts/model/draft-views.ts';
import { GroupRequestCountSchema } from '#src/features/drafts/model/group-request-count.ts';
import { StageCatalogSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { StudioFocusSchema, StudioOverviewSchema } from '#src/features/drafts/model/studio-overview.ts';
import { GalleryPageSchema, GalleryPositionSchema, HistoryPageSchema } from '#src/features/generations/model/gallery-views.ts';
import { GenerationDeletionSchema, PollOutcomeSchema, RepeatRequestSchema, StoredResultSchema, SubmittedGenerationSummarySchema } from '#src/features/generations/model/generation-views.ts';
import { GroupDeletionSchema, GroupProgressSchema, GroupSubmissionSchema } from '#src/features/generations/model/group-views.ts';
import { MAX_POLL_WAIT_SECONDS } from '#src/features/generations/model/polling-policy.ts';
import { ResultChunkSchema } from '#src/features/results/model/result-views.ts';
import { addressedInput, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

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
 * An integer schema limited to an inclusive range.
 */
const boundedInteger = (minimum: number, maximum: number) => {
  return Schema.Int.check(
    Schema.isBetween({
      maximum,
      minimum,
    }),
  );
};

/**
 * An integer schema limited to an inclusive range that decodes a missing key as its minimum.
 */
const boundedIntegerFromMinimum = (minimum: number, maximum: number) => {
  return boundedInteger(minimum, maximum).pipe(Schema.withDecodingDefaultKey(Effect.succeed(minimum)));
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
 * Reads connection and composition status, optionally focused on one draft.
 */
export const ComposeOpen = Tool.make('compose_open', {
  description: 'Read connection and composition status for the conversational workflow',
  failure: ToolFailureSchema,
  parameters: StudioFocusSchema,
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
  parameters: GalleryPositionSchema,
  success: GalleryPageSchema,
}).annotateMerge(READING_TOOL);

/**
 * Deletes one generation's saved image and history entry.
 */
export const ComposeDeleteGeneration = Tool.make('compose_delete_generation', {
  description:
    'Delete one generation’s saved image and history entry. Preserves drafts and reference images. Keeps a minimal deletion marker to prevent request-ID reuse. Does not cancel BFL jobs or refund charges. Use only when the user requests deletion of the selected generation.',
  failure: ToolFailureSchema,
  parameters: GenerationRefSchema,
  success: GenerationDeletionSchema,
}).annotateMerge(DELETING_TOOL);

/**
 * Reads a draft with its reference images, which reach the model as image content.
 */
export const ComposeRead = Tool.make('compose_read', {
  description: 'Read a composition including all saved reference images and referenceMap, mapping each key/purpose to its exact prompt tag and image number',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({
    draftId: Schema.String,
  }),
  success: DraftReadSummarySchema,
}).annotateMerge(READING_TOOL);

/**
 * Attaches a chat photo through the host's native file input.
 */
export const ComposeAttachImage = Tool.make('compose_attach_image', {
  description:
    'Attach a user-uploaded chat photo to an existing draft as scene, person or an optional named reference (role reference, referenceKey and purpose) using the native file input. Downloads a JPEG or PNG and stores it as an upright JPEG (EXIF orientation applied, metadata other than the color profile removed), returns saved image ID and dimensions. Never generates or charges.',
  failure: ToolFailureSchema,
  parameters: attachmentRequest(NativeFileSchema),
  success: DraftViewSchema,
})
  .annotateMerge(STUDIO_TOOL)
  .annotate(Tool.Meta, {
    'openai/fileParams': ['file'],
  });

/**
 * Detaches one optional named reference from a draft.
 */
export const ComposeRemoveReference = Tool.make('compose_remove_reference', {
  description:
    'Detach one optional named reference from the current draft. Preserves scene/person, old versions and shared image assets. Rebuild the complete prompt and boxes using the returned referenceMap before generation. Does not generate or charge.',
  failure: ToolFailureSchema,
  parameters: Schema.Struct({
    draftId: Schema.String,
    referenceKey: Schema.String,
  }),
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Reads the stage catalog that orders the questionnaire.
 */
export const ComposeStageCatalog = Tool.make('compose_stage_catalog', {
  description:
    'Read the stage catalog: every questionnaire stage in order (image uploads, choices, the final review and generation), which choice stages are optional, when a conditional stage applies and what each stage asks. Confirm a selected option with compose_update.answers under its stage ID; every draft reports the stage it asks next as nextStage. Option content is yours to write from the images.',
  failure: ToolFailureSchema,
  success: StageCatalogSchema,
}).annotateMerge(READING_TOOL);

/**
 * Saves confirmed questionnaire answers, the output resolution and the final prompt of a draft.
 */
export const ComposeUpdate = Tool.make('compose_update', {
  description:
    "Save confirmed questionnaire answers (answers: the selected option under its stage ID, in the stage catalog's order; an answer that skips a stage, a stage whose condition does not hold or a malformed option is rejected), output resolution, a complete final-image prompt and the measured layout rows (boxes); does not generate. Boxes are [top,left,bottom,right] integers on a 0–1000 grid of the scene. For a replacement, always add faceBbox to the person_1 row with from: null: a tight box around the face of the scene person being replaced, without hair, inside that row's tgtBbox. faceBbox is rejected on any other row.",
  failure: ToolFailureSchema,
  parameters: CompositionChangesSchema.mapFields(
    Struct.assign({
      draftId: Schema.String,
    }),
  ),
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Lists the saved generations of one draft.
 */
export const ComposeHistory = Tool.make('compose_history', {
  description: 'List saved generations of a draft with request IDs and lineage; use these IDs to select any version for prompt revision',
  failure: ToolFailureSchema,
  parameters: GalleryPositionSchema.mapFields(
    Struct.assign({
      draftId: Schema.String,
    }),
  ),
  success: HistoryPageSchema,
}).annotateMerge(READING_TOOL);

/**
 * Prepares a fresh-version draft from a completed version.
 */
export const ComposeEdit = Tool.make('compose_edit', {
  description:
    'Prepare a fresh-version draft from a completed version’s saved prompt and original uploaded scene/person references. Never uses the generated output as an input. Revise the complete prompt and boxes with compose_update before compose_generate. Does not generate or charge.',
  failure: ToolFailureSchema,
  parameters: addressedInput({
    instruction: Schema.String,
  }),
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Submits one paid generation.
 */
export const ComposeGenerate = Tool.make('compose_generate', {
  description: 'Submit one paid FLUX 3 Image generation for this draft. Never retry with a different requestId after an uncertain response.',
  failure: ToolFailureSchema,
  parameters: GenerationRefSchema,
  success: SubmittedGenerationSummarySchema,
}).annotateMerge(PROVIDER_TOOL);

/**
 * Links the private preview page of a finished generation.
 */
export const ComposeResult = Tool.make('compose_result', {
  description: 'Get the private Studio image preview page (result.viewUrl) and download link for a completed image; return the viewUrl to the user. No new generation',
  failure: ToolFailureSchema,
  parameters: GenerationRefSchema,
  success: StoredResultSchema,
}).annotateMerge(READING_TOOL);

/**
 * Recovers a stored image in bounded chunks.
 */
export const ComposeResultChunk = Tool.make('compose_result_chunk', {
  description: 'Recover a stored image in bounded 48 KiB chunks when direct download is unavailable. Reassemble locally; do not print the data.',
  failure: ToolFailureSchema,
  parameters: addressedInput({
    offset: Schema.Natural,
  }),
  success: ResultChunkSchema,
}).annotateMerge(READING_TOOL);

/**
 * Polls one submitted generation, optionally waiting for it to settle.
 */
export const ComposePoll = Tool.make('compose_poll', {
  description:
    'Poll an existing generation without submitting a new one. Set waitSeconds:20 to check periodically for up to 20 seconds. When polling.continuePolling is true, automatically call compose_poll again with the SAME IDs until Ready or a terminal failure; do not ask the user to refresh. At Ready, call compose_result and deliver its viewUrl.',
  failure: ToolFailureSchema,
  parameters: addressedInput({
    waitSeconds: boundedIntegerFromMinimum(0, MAX_POLL_WAIT_SECONDS),
  }),
  success: PollOutcomeSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Repeats one generation into its group as a new paid generation.
 */
export const ComposeRepeat = Tool.make('compose_repeat', {
  description:
    'Submit one paid FLUX 3 Image repeat of an existing generation: its saved prompt, references, layout and resolution again under the new repeatRequestId, recorded as repeatOf. The repeat joins the original’s generation group; an original without a group starts a new group of the two. Only when the user asks for another version of that image. Calling again with the SAME repeatRequestId returns the same repeat without paying again; never retry with a different repeatRequestId after an uncertain response. Poll it with compose_poll using draftId and repeatRequestId.',
  failure: ToolFailureSchema,
  parameters: RepeatRequestSchema,
  success: SubmittedGenerationSummarySchema,
}).annotateMerge(PROVIDER_TOOL);

/**
 * Starts a paid generation group from a draft, or submits the next images of that request.
 */
export const ComposeGenerateGroup = Tool.make('compose_generate_group', {
  description:
    'Start a user-requested generation group of 1–50 paid BFL images from this draft’s current composition, which the group keeps for every image it adds. requestId names the group. Starts at most three images per call; when submissionRemaining is true, call again with the SAME draftId, requestId and count, which submits only the images not yet started. Never replace the group ID after an uncertain response. Count is required from the user; each image may incur a BFL charge.',
  failure: ToolFailureSchema,
  parameters: addressedInput({
    count: GroupRequestCountSchema,
  }),
  success: GroupSubmissionSchema,
}).annotateMerge(PROVIDER_TOOL);

/**
 * Reads a saved generation group without contacting the provider.
 */
export const ComposeGroupStatus = Tool.make('compose_group_status', {
  description:
    'Read one saved generation group: its members in creation order, each with its request ID, origin (bulk or repeat) and repeatOf, and progress counts, without contacting BFL or submitting anything. Returns its single Studio group detail URL.',
  failure: ToolFailureSchema,
  parameters: GenerationRefSchema,
  success: GroupProgressSchema,
}).annotateMerge(READING_TOOL);

/**
 * Deletes a generation group with all its members.
 */
export const ComposeDeleteGroup = Tool.make('compose_delete_group', {
  description:
    'Delete a user-selected generation group and all its saved member images/history, repeats included. Nothing can be added to the deleted group afterwards, also not by resuming its request. Does not cancel or refund provider jobs. Preserves drafts/references.',
  failure: ToolFailureSchema,
  parameters: GenerationRefSchema,
  success: GroupDeletionSchema,
}).annotateMerge(DELETING_TOOL);

/**
 * Checks the submitted members of a generation group.
 */
export const ComposePollGroup = Tool.make('compose_poll_group', {
  description:
    'Check up to three generating members of a group. Never submits or charges. Continue with nextPollCursor while polling.continuePolling is true. Images of a group request not started yet require compose_generate_group with the original requestId and count. Deliver the group viewUrl.',
  failure: ToolFailureSchema,
  parameters: addressedInput({
    pollCursor: Schema.Natural.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))),
  }),
  success: GroupProgressSchema,
}).annotateMerge(STUDIO_TOOL);
