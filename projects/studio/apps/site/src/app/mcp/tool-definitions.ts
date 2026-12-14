import { Tool } from 'effect/ai';

import { ToolFailureSchema } from '#src/app/mcp/tool-failure-schema.ts';
import { DELETING_TOOL, OPEN_WORLD_TOOL, READING_TOOL, STUDIO_TOOL } from '#src/app/mcp/tool-hints.ts';
import { APP_TOOL_WIDGET_META, TOOL_WIDGET_META } from '#src/app/mcp/widget-meta.ts';
import { UploadAttachmentSchema, WebAttachmentRequestSchema } from '#src/features/drafts/model/attachment-request.ts';
import { DraftAddressSchema, DraftDeletionSchema, DraftReadSummarySchema, DraftRevisionSchema, DraftViewSchema, ReferenceRemovalSchema, ReferenceRequestSchema } from '#src/features/drafts/model/draft-views.ts';
import { ModeChoiceSchema } from '#src/features/drafts/model/mode-choice.ts';
import { StageCatalogSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { StudioFocusSchema, StudioOverviewSchema } from '#src/features/drafts/model/studio-overview.ts';
import { EditRequestSchema, GenerationDeletionSchema, PollOutcomeSchema, PollRequestSchema, RepeatRequestSchema, StoredResultSchema, SubmittedGenerationSummarySchema } from '#src/features/generations/model/generation-views.ts';
import { GroupDeletionSchema, GroupPollRequestSchema, GroupProgressSchema, GroupStartRequestSchema, GroupSubmissionSchema } from '#src/features/generations/model/group-views.ts';
import { HistoryPageSchema, HistoryStartSchema, ListingPageSchema } from '#src/features/generations/model/listing-views.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { ListingStartSchema } from '#src/shared/model/listing-start.ts';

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
})
  .annotateMerge(STUDIO_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);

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
 * Deletes one draft that has no generation left, with the uploads nothing else names.
 */
export const ComposeDeleteDraft = Tool.make('compose_delete_draft', {
  description:
    'Delete one draft of the user and the photos they uploaded to it once no other draft or saved generation uses them. Refused while the draft still has a generation (delete those first with compose_delete_generation or compose_delete_group) or a submission that is still starting. Use only when the user requests deletion of the selected draft.',
  failure: ToolFailureSchema,
  parameters: DraftAddressSchema,
  success: DraftDeletionSchema,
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
 * Restores the upload and mode controls when the draft card is missing.
 */
export const ComposeShowDraft = Tool.make('compose_show_draft', {
  description:
    'Show the draft card only when the user needs to upload the scene or person, choose the generation mode, or recover missing photo previews after compose_read. During Walk through, use compose_draft_state for progress and keep questions in chat.',
  failure: ToolFailureSchema,
  parameters: DraftAddressSchema,
  success: DraftViewSchema,
})
  .annotateMerge(READING_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);

/**
 * Reads a draft with its reference images, which reach the model as image content.
 */
export const ComposeRead = Tool.make('compose_read', {
  description:
    'Read a composition with saved reference metadata and referenceMap. The pixels of the saved references arrive as image content of the result, one image per saved reference in the order of the keys of images (scene, person, then optional references), each a preview of at most 1280 pixels on its longer side; images reports the stored dimensions, and the structured result carries no image data. Does not generate or charge.',
  failure: ToolFailureSchema,
  parameters: DraftAddressSchema,
  success: DraftReadSummarySchema,
}).annotateMerge(READING_TOOL);

/**
 * Saves the choice made on the draft card and returns the photos for its message.
 */
export const ComposeChooseMode = Tool.make('compose_choose_mode', {
  description: 'Save the generation mode selected on the draft card.',
  failure: ToolFailureSchema,
  parameters: ModeChoiceSchema,
  success: DraftViewSchema,
})
  .annotateMerge(STUDIO_TOOL)
  .annotate(Tool.Meta, APP_TOOL_WIDGET_META);

/**
 * Attaches the photo the user uploaded in the draft card; only the widget calls it.
 */
export const ComposeAttachImage = Tool.make('compose_attach_image', {
  description:
    'Called by the draft card’s upload control only. Attach the photo the user uploaded in the card to its draft as scene, person or a requested named reference (role reference, referenceKey and purpose). Downloads an image in any common format (JPEG, PNG, HEIC, WebP, AVIF, GIF, TIFF and more; first frame of an animated or multi-page file) and stores it as an upright JPEG (EXIF orientation applied, metadata other than the color profile removed), returns saved image ID and dimensions. Never generates or charges.',
  failure: ToolFailureSchema,
  parameters: UploadAttachmentSchema,
  success: DraftViewSchema,
})
  .annotateMerge(STUDIO_TOOL)
  .annotate(Tool.Meta, APP_TOOL_WIDGET_META);

/**
 * Asks for the upload of an optional named reference: the draft card it answers offers its upload control.
 */
export const ComposeRequestReference = Tool.make('compose_request_reference', {
  description:
    'Ask the user to upload an optional named reference photo (role reference) for an existing draft: checks the referenceKey, the purpose and that the draft has room for another reference, and returns the draft card with an upload control for that reference. The user uploads the photo in the card; it is saved under the key with the purpose. Stores nothing itself; never generates or charges.',
  failure: ToolFailureSchema,
  parameters: ReferenceRequestSchema,
  success: DraftViewSchema,
})
  .annotateMerge(READING_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);

/**
 * Attaches an image on the public web by its URL, for an image ChatGPT can link but the user did not upload.
 */
export const ComposeAttachImageUrl = Tool.make('compose_attach_image_url', {
  description:
    'Attach an image by its direct public HTTPS URL (an image found on the web or linked in the conversation, not a chat upload) to an existing draft as scene, person or an optional named reference (role reference, referenceKey and purpose). Follows up to 3 redirects; refuses IP addresses, local hosts, credentials and non-standard ports. Same formats, limits and upright JPEG storage as compose_attach_image; returns saved image ID and dimensions. Never generates or charges.',
  failure: ToolFailureSchema,
  parameters: WebAttachmentRequestSchema,
  success: DraftViewSchema,
})
  .annotateMerge(OPEN_WORLD_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);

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
    'Read the stage catalog: every questionnaire stage in order (image uploads, choices, the final review and generation), which choice stages are optional, when a conditional stage applies and what each stage asks. It is fixed: read it once per chat. Confirm a selected option with compose_update.answers under its stage ID; every draft reports the stage it asks next as nextStage and what it waits for as awaiting (user, assistant, or the result of its submitted lastJob). Write options from the images. For every Walk through question, use only ChatGPT’s native questionnaire tool. Ask one stage at a time and wait. If unavailable, pause.',
  failure: ToolFailureSchema,
  success: StageCatalogSchema,
}).annotateMerge(READING_TOOL);

/**
 * Saves confirmed questionnaire answers, the output resolution and the final prompt of a draft.
 */
export const ComposeUpdate = Tool.make('compose_update', {
  description:
    "Save confirmed answers (including Surprise me choices), resolution, full prompt and measured layout rows (boxes) together. Key answers by stage ID in catalog order. Skipped stages, unmet conditions and malformed choices are rejected. Does not generate. Set held:true for a hold or prepare-only request. Only an explicit release permits held:false. When awaiting is result, track lastJob. Otherwise follow nextStage until planReady is true. Ask Walk through questions only via ChatGPT’s native questionnaire tool. If unavailable, pause. This checks the draft only, never payment intent or BFL connectivity. Boxes are [top,left,bottom,right] integers on a 0–1000 grid of the scene. For a replacement, always add faceBbox to the person_1 row with from: null: a tight box around the face of the scene person being replaced, without hair, inside that row's tgtBbox. faceBbox is rejected on any other row.",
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
    'Prepare a fresh-version draft from a completed version’s saved prompt and original uploaded scene/person references. Never uses the generated output as an input. Save the complete child plan with compose_update and follow the same submission rules as a new composition. The parent Ready result is not the requested child. Does not generate or charge.',
  failure: ToolFailureSchema,
  parameters: EditRequestSchema,
  success: DraftViewSchema,
}).annotateMerge(STUDIO_TOOL);

/**
 * Submits one paid generation.
 */
export const ComposeGenerate = Tool.make('compose_generate', {
  description:
    'Submit one paid FLUX 3.1 Image generation for this draft. A draft renders one individual generation at a time: it records the request as lastJob before BFL is asked, repeats of the same requestId return that generation without paying again, and any other requestId is refused while that generation is running, finished or of uncertain outcome. Its card tracks the generation and shows the finished image, so the turn may end once the submission is confirmed. Poll lastJob instead of submitting again; change the image with compose_edit or render it again with compose_repeat. Only after it failed or was deleted does a new requestId submit a fresh attempt. A request that claimed the draft but never saved its generation holds it for one minute; repeat the same requestId meanwhile.',
  failure: ToolFailureSchema,
  parameters: GenerationRefSchema,
  success: SubmittedGenerationSummarySchema,
})
  .annotateMerge(OPEN_WORLD_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);

/**
 * Links the private preview page of a finished generation.
 */
export const ComposeResult = Tool.make('compose_result', {
  description: 'Get the private Studio image preview page (result.viewUrl) and download link for a completed image; return the viewUrl to the user. No new generation',
  failure: ToolFailureSchema,
  parameters: GenerationRefSchema,
  success: StoredResultSchema,
})
  .annotateMerge(READING_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);

/**
 * Polls one submitted generation, optionally waiting for it to settle.
 */
export const ComposePoll = Tool.make('compose_poll', {
  description:
    'Poll an existing generation without submitting a new one. Set waitSeconds:20 to check periodically for up to 20 seconds. When polling.continuePolling is true, automatically call compose_poll again with the SAME IDs until Ready or a terminal failure; do not ask the user to refresh. At Ready, call compose_result and deliver the viewUrl.',
  failure: ToolFailureSchema,
  parameters: PollRequestSchema,
  success: PollOutcomeSchema,
})
  .annotateMerge(STUDIO_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);

/**
 * Repeats one generation into its group as a new paid generation.
 */
export const ComposeRepeat = Tool.make('compose_repeat', {
  description:
    'Submit one paid FLUX 3.1 Image repeat of an existing generation: its saved prompt, references, layout and resolution again under the new repeatRequestId, recorded as repeatOf. The repeat joins the original’s generation group; an original without a group starts a new group of the two. Only when the user asks for another version of that image. Calling again with the SAME repeatRequestId returns the same repeat without paying again; never retry with a different repeatRequestId after an uncertain response. Poll it with compose_poll using draftId and repeatRequestId.',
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
})
  .annotateMerge(READING_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);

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
})
  .annotateMerge(STUDIO_TOOL)
  .annotate(Tool.Meta, TOOL_WIDGET_META);
