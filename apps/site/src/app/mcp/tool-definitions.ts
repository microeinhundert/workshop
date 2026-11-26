import { Context, Schema } from 'effect';
import { Tool } from 'effect/ai';

import { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import { InspectionOutputSchema } from '#src/app/mcp/inspection-output.ts';
import { ReferenceOutputSchema } from '#src/app/mcp/reference-output.ts';
import { attachmentRequest, WebAttachmentRequestSchema } from '#src/features/drafts/model/attachment-request.ts';
import { DraftAddressSchema, DraftRevisionSchema, DraftViewSchema, ReferenceRemovalSchema } from '#src/features/drafts/model/draft-views.ts';
import { StageCatalogSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { StudioFocusSchema, StudioOverviewSchema } from '#src/features/drafts/model/studio-overview.ts';
import { EditRequestSchema, GenerationDeletionSchema, PollOutcomeSchema, PollRequestSchema, RepeatRequestSchema, StoredResultSchema, SubmittedGenerationSummarySchema } from '#src/features/generations/model/generation-views.ts';
import { GroupDeletionSchema, GroupPollRequestSchema, GroupProgressSchema, GroupStartRequestSchema, GroupSubmissionSchema } from '#src/features/generations/model/group-views.ts';
import { ListingStartSchema } from '#src/features/generations/model/listing-start.ts';
import { HistoryPageSchema, HistoryStartSchema, ListingPageSchema } from '#src/features/generations/model/listing-views.ts';
import { InspectionRequestSchema } from '#src/features/results/model/inspection-image.ts';
import { ResultChunkRequestSchema, ResultChunkSchema } from '#src/features/results/model/result-views.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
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
 * Hints of a tool that reaches outside the Studio: paid work at the external image provider, or an image on the
 * public web.
 */
const OPEN_WORLD_TOOL = STUDIO_TOOL.pipe(Context.add(Tool.OpenWorld, true));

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
  parameters: ListingStartSchema,
  success: ListingPageSchema,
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
 * Reads the saved fields of one owned draft without returning reference pixels.
 */
export const ComposeDraftState = Tool.make('compose_draft_state', {
  description:
    'Read one owned draft’s saved answers, prompt, layout, resolution, reference metadata, referenceMap, nextStage, awaiting and lineage without image bytes. Prefer for routine callbacks and preflight when the same references are already inspected. Use compose_read only for missing or changed reference pixels. Does not modify, generate or charge.',
  failure: ToolFailureSchema,
  parameters: DraftAddressSchema,
  success: DraftViewSchema,
}).annotateMerge(READING_TOOL);

/**
 * Reads a draft with its reference images, which reach the model as image content.
 */
export const ComposeRead = Tool.make('compose_read', {
  description:
    'Read a composition with saved reference metadata, referenceMap and typed image blocks in imageContents keyed by the same slots as images. Each block is a preview of at most 1280 pixels on its longer side; images reports the stored dimensions. Forward each block through image(...), including on structured-only hosts; do not print imageContents or the whole result. Native MCP image content is also returned. Does not generate or charge.',
  failure: ToolFailureSchema,
  parameters: DraftAddressSchema,
  success: ReferenceOutputSchema,
}).annotateMerge(READING_TOOL);

/**
 * Attaches a chat photo through the host's native file input.
 */
export const ComposeAttachImage = Tool.make('compose_attach_image', {
  description:
    'Attach a user-uploaded chat photo to an existing draft as scene, person or an optional named reference (role reference, referenceKey and purpose) using the native file input. Downloads an image in any common format (JPEG, PNG, HEIC, WebP, AVIF, GIF, TIFF and more; first frame of an animated or multi-page file) and stores it as an upright JPEG (EXIF orientation applied, metadata other than the color profile removed), returns saved image ID and dimensions. Never generates or charges.',
  failure: ToolFailureSchema,
  parameters: attachmentRequest(NativeFileSchema),
  success: DraftViewSchema,
})
  .annotateMerge(STUDIO_TOOL)
  .annotate(Tool.Meta, {
    'openai/fileParams': ['file'],
  });

/**
 * Attaches an image on the public web by its URL, for an image ChatGPT can link but the user did not upload.
 */
export const ComposeAttachImageUrl = Tool.make('compose_attach_image_url', {
  description:
    'Attach an image by its direct public HTTPS URL (an image found on the web or linked in the conversation, not a chat upload) to an existing draft as scene, person or an optional named reference (role reference, referenceKey and purpose). Follows up to 3 redirects; refuses IP addresses, local hosts, credentials and non-standard ports. Same formats, limits and upright JPEG storage as compose_attach_image; returns saved image ID and dimensions. Never generates or charges.',
  failure: ToolFailureSchema,
  parameters: WebAttachmentRequestSchema,
  success: DraftViewSchema,
}).annotateMerge(OPEN_WORLD_TOOL);

/**
 * Detaches one optional named reference from a draft.
 */
export const ComposeRemoveReference = Tool.make('compose_remove_reference', {
  description: 'Detach one optional named reference from the current draft. Preserves scene/person, old versions and shared image assets. Rebuild the complete prompt and boxes using the returned referenceMap before generation. Does not generate or charge.',
  failure: ToolFailureSchema,
  parameters: ReferenceRemovalSchema,
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Reads the stage catalog that orders the questionnaire.
 */
export const ComposeStageCatalog = Tool.make('compose_stage_catalog', {
  description:
    'Read the stage catalog: every questionnaire stage in order (image uploads, choices, the final review and generation), which choice stages are optional, when a conditional stage applies and what each stage asks. It is fixed: read it once per chat. Confirm a selected option with compose_update.answers under its stage ID; every draft reports the stage it asks next as nextStage and what it waits for as awaiting (user, assistant, or the result of its submitted lastJob). Option content is yours to write from the images.',
  failure: ToolFailureSchema,
  success: StageCatalogSchema,
}).annotateMerge(READING_TOOL);

/**
 * Saves confirmed questionnaire answers, the output resolution and the final prompt of a draft.
 */
export const ComposeUpdate = Tool.make('compose_update', {
  description:
    "Save confirmed questionnaire answers, including creative decisions delegated by Surprise me (answers: the selected option under its stage ID, in the stage catalog's order; an answer that skips a stage, a stage whose condition does not hold or a malformed option is rejected), output resolution, a complete final-image prompt and the measured layout rows (boxes), all in one call; does not generate by itself. The returned draft's awaiting says what comes next: assistant means keep working in this turn (answer the remaining Surprise me choices, or at reviewAndGenerate verify and submit), user means ask nextStage, result means lastJob is already submitted and is only tracked. A save is never the end of the turn while awaiting is assistant, unless the user asked to hold. Boxes are [top,left,bottom,right] integers on a 0–1000 grid of the scene. For a replacement, always add faceBbox to the person_1 row with from: null: a tight box around the face of the scene person being replaced, without hair, inside that row's tgtBbox. faceBbox is rejected on any other row.",
  failure: ToolFailureSchema,
  parameters: DraftRevisionSchema,
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Lists the saved generations of one draft.
 */
export const ComposeHistory = Tool.make('compose_history', {
  description: 'List saved generations of a draft with request IDs and lineage; use these IDs to select any version for prompt revision',
  failure: ToolFailureSchema,
  parameters: HistoryStartSchema,
  success: HistoryPageSchema,
}).annotateMerge(READING_TOOL);

/**
 * Prepares a fresh-version draft from a completed version.
 */
export const ComposeEdit = Tool.make('compose_edit', {
  description:
    'Prepare a fresh-version draft from a completed version’s saved prompt and original uploaded scene/person references. Never uses the generated output as an input. The child awaits the assistant: save its complete prompt and boxes with compose_update, then submit it once with compose_generate, poll and inspect it, unless the user asked to hold. The parent Ready result is not the requested child. For a Walk through and verify version, purpose is required: correction for an automatic verification correction (shares that output’s budget of five paid corrections) or user_edit for a change the user asked for. Does not generate or charge.',
  failure: ToolFailureSchema,
  parameters: EditRequestSchema,
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Submits one paid generation.
 */
export const ComposeGenerate = Tool.make('compose_generate', {
  description:
    'Submit one paid FLUX 3 Image generation for this draft. A draft renders one individual generation at a time: it records the request as lastJob before BFL is asked, repeats of the same requestId return that generation without paying again, and any other requestId is refused while that generation is running, finished or of uncertain outcome. Poll lastJob instead; change the image with compose_edit or render it again with compose_repeat. Only after it failed or was deleted does a new requestId submit a fresh attempt. A request that claimed the draft but never saved its generation holds it for one minute; repeat the same requestId meanwhile.',
  failure: ToolFailureSchema,
  parameters: GenerationRefSchema,
  success: SubmittedGenerationSummarySchema,
}).annotateMerge(OPEN_WORLD_TOOL);

/**
 * Links the private preview page of a finished generation.
 */
export const ComposeResult = Tool.make('compose_result', {
  description: 'Get the private Studio image preview page (result.viewUrl) and download link for a completed image; return the viewUrl to the user. Then call compose_inspect_image to inspect actual pixels. No new generation',
  failure: ToolFailureSchema,
  parameters: GenerationRefSchema,
  success: StoredResultSchema,
}).annotateMerge(READING_TOOL);

/**
 * Gives the model actual pixels of a ready image for visual inspection.
 */
export const ComposeInspectImage = Tool.make('compose_inspect_image', {
  description:
    'Visually inspect a completed generation: returns metadata and a typed image block in result.image, also emitted as native MCP image content. In code, forward image(result.image), or image(result.structuredContent.image) for a full MCP envelope; text(metadata) alone is not visual inspection. Never print the whole result or image data. Uses a private uncropped preview, default width 960; request 1600 or 2048 for finer detail. Call after compose_result, for each Ready group member, and before judging hair, face, clothing, placement or pose. Does not generate or authorize another paid job. Never ask the user to re-upload a generated result.',
  failure: ToolFailureSchema,
  parameters: InspectionRequestSchema,
  success: InspectionOutputSchema,
}).annotateMerge(READING_TOOL);

/**
 * Recovers a stored image in bounded chunks.
 */
export const ComposeResultChunk = Tool.make('compose_result_chunk', {
  description: 'Recover a stored image in bounded 48 KiB chunks when direct download is unavailable. Reassemble locally; do not print the data.',
  failure: ToolFailureSchema,
  parameters: ResultChunkRequestSchema,
  success: ResultChunkSchema,
}).annotateMerge(READING_TOOL);

/**
 * Polls one submitted generation, optionally waiting for it to settle.
 */
export const ComposePoll = Tool.make('compose_poll', {
  description:
    'Poll an existing generation without submitting a new one. Set waitSeconds:20 to check periodically for up to 20 seconds. When polling.continuePolling is true, automatically call compose_poll again with the SAME IDs until Ready or a terminal failure; do not ask the user to refresh. At Ready, call compose_result, then compose_inspect_image and deliver the viewUrl.',
  failure: ToolFailureSchema,
  parameters: PollRequestSchema,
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
}).annotateMerge(OPEN_WORLD_TOOL);

/**
 * Starts a paid generation group from a draft, or submits the next images of that request.
 */
export const ComposeGenerateGroup = Tool.make('compose_generate_group', {
  description:
    'Start a user-requested generation group of 1–50 paid BFL images from this draft’s current composition, which the group keeps for every image it adds. requestId names the group. Starts at most three images per call; when submissionRemaining is true, call again with the SAME draftId, requestId and count, which submits only the images not yet started. Never replace the group ID after an uncertain response. A new group is refused while an individual generation submitted from the draft is running, finished or of uncertain outcome. Count is required from the user; each image may incur a BFL charge.',
  failure: ToolFailureSchema,
  parameters: GroupStartRequestSchema,
  success: GroupSubmissionSchema,
}).annotateMerge(OPEN_WORLD_TOOL);

/**
 * Reads a saved generation group without contacting the provider.
 */
export const ComposeGroupStatus = Tool.make('compose_group_status', {
  description: 'Read one saved generation group: its members in creation order, each with its request ID, origin (bulk or repeat) and repeatOf, and progress counts, without contacting BFL or submitting anything. Returns its single Studio group detail URL.',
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
  parameters: GroupPollRequestSchema,
  success: GroupProgressSchema,
}).annotateMerge(STUDIO_TOOL);
