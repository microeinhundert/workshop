import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, flow, Layer, Struct } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { attachmentFailureResult, logAttachmentFailed, logAttachmentStarted } from '#src/app/mcp/attachment-diagnostics.ts';
import { groupLink, inspectionImage, referenceImages, resultLink, snapshotImages } from '#src/app/mcp/content-blocks.ts';
import { contentTool, encodeJsonWith, encodeWith, failureResult, outputs, type RegisteredContentTool, withoutBlocks } from '#src/app/mcp/content-tool.ts';
import { draftCardMeta, draftCardOutputs } from '#src/app/mcp/draft-card-outputs.ts';
import { inspectionOutput } from '#src/app/mcp/inspection-output.ts';
import { referenceOutput } from '#src/app/mcp/reference-output.ts';
import { resultCardOutputs } from '#src/app/mcp/result-card-outputs.ts';
import { snapshotCardOutputs } from '#src/app/mcp/snapshot-card-outputs.ts';
import { snapshotInspectionOutput } from '#src/app/mcp/snapshot-inspection-output.ts';
import { ComposeAttachSnapshot, SnapshotInspect, SnapshotPreview } from '#src/app/mcp/snapshot-tool-definitions.ts';
import {
  ComposeAttachImage,
  ComposeAttachImageUrl,
  ComposeCreate,
  ComposeDraftState,
  ComposeGenerateGroup,
  ComposeGroupStatus,
  ComposeInspectImage,
  ComposePoll,
  ComposePollGroup,
  ComposeRead,
  ComposeRemoveReference,
  ComposeRequestReference,
  ComposeResult,
  ComposeResultChunk,
  ComposeUpdate,
} from '#src/app/mcp/tool-definitions.ts';
import type { ContentToolkit } from '#src/app/mcp/tool-registry.ts';
import { withDraftCard } from '#src/app/views/draft-card-view.ts';
import { LINKED_VIEWS } from '#src/app/views/linked-views.ts';
import { PHOTO_VIEWS } from '#src/app/views/photo-views.ts';
import { type CardSubject, withResultCard } from '#src/app/views/result-card-view.ts';
import { SNAPSHOT_TOOL_VIEWS } from '#src/app/views/snapshot-tool-views.ts';
import type { AttachmentRequest, WebAttachmentRequest } from '#src/features/drafts/model/attachment-request.ts';
import { DraftReadSummarySchema } from '#src/features/drafts/model/draft-views.ts';
import { requestedReferenceSlot } from '#src/features/drafts/model/upload-slot.ts';
import { InspectionSummarySchema } from '#src/features/results/model/inspection-image.ts';
import { ResultChunkPositionSchema } from '#src/features/results/model/result-views.ts';
import { SnapshotPreviewSummariesSchema } from '#src/features/snapshots/model/snapshot-preview.ts';

/**
 * Attaches a photo the draft card uploaded, logging the shape of its file input and, on failure, the attachment diagnostics.
 */
const attachImage = Effect.fnUntraced(function* (studio: Studio, request: AttachmentRequest) {
  yield* logAttachmentStarted(request.file);

  return yield* PHOTO_VIEWS.attachImage.run(studio, request).pipe(Effect.tapError(logAttachmentFailed));
});

/**
 * Attaches a public web image, logging the attachment diagnostics on failure.
 */
const attachWebImage = (studio: Studio, request: WebAttachmentRequest) => {
  return PHOTO_VIEWS.attachWebImage.run(studio, request).pipe(Effect.tapError(logAttachmentFailed));
};

/**
 * The generation a tool that answers one generation shows on its result card.
 */
const singleSubjects = (shown: CardSubject) => {
  return [shown];
};

/**
 * The generations a tool that answers a generation group shows on its result card: its members.
 */
const groupSubjects = (group: { readonly items: readonly CardSubject[] }) => {
  return group.items;
};

/**
 * The name of a content tool.
 */
type ContentToolName = keyof typeof ContentToolkit.tools;

/**
 * The handler of every content tool by its name, so a tool listed in `ContentToolkit` without one, or a key that holds
 * another tool's handler, fails to compile.
 */
const CONTENT_TOOL_LAYERS = LookupTable.make<{ readonly [Name in ContentToolName]: RegisteredContentTool<Name> }>({
  compose_attach_image: contentTool({
    ...draftCardOutputs(ComposeAttachImage.successSchema),
    blocks: withoutBlocks,
    failure: attachmentFailureResult,
    tool: ComposeAttachImage,
    view: withDraftCard({
      ...PHOTO_VIEWS.attachImage,
      run: attachImage,
    }),
  }),
  compose_attach_image_url: contentTool({
    ...draftCardOutputs(ComposeAttachImageUrl.successSchema),
    blocks: withoutBlocks,
    failure: attachmentFailureResult,
    tool: ComposeAttachImageUrl,
    view: withDraftCard({
      ...PHOTO_VIEWS.attachWebImage,
      run: attachWebImage,
    }),
  }),
  compose_attach_snapshot: contentTool({
    ...draftCardOutputs(ComposeAttachSnapshot.successSchema),
    blocks: withoutBlocks,
    failure: failureResult,
    tool: ComposeAttachSnapshot,
    view: withDraftCard(SNAPSHOT_TOOL_VIEWS.attachSnapshot),
  }),
  compose_create: contentTool({
    ...draftCardOutputs(ComposeCreate.successSchema),
    blocks: withoutBlocks,
    failure: failureResult,
    tool: ComposeCreate,
    view: withDraftCard(LINKED_VIEWS.create),
  }),
  compose_draft_state: contentTool({
    ...draftCardOutputs(ComposeDraftState.successSchema),
    blocks: withoutBlocks,
    failure: failureResult,
    tool: ComposeDraftState,
    view: withDraftCard(LINKED_VIEWS.draftState),
  }),
  compose_generate_group: contentTool({
    ...outputs(ComposeGenerateGroup.successSchema),
    blocks: groupLink,
    failure: failureResult,
    tool: ComposeGenerateGroup,
    view: LINKED_VIEWS.submitGroup,
  }),
  compose_group_status: contentTool({
    ...resultCardOutputs(ComposeGroupStatus.successSchema),
    blocks: ({ view }) => {
      return groupLink(view);
    },
    failure: failureResult,
    tool: ComposeGroupStatus,
    view: withResultCard(LINKED_VIEWS.groupStatus, groupSubjects),
  }),
  compose_inspect_image: contentTool({
    blocks: inspectionImage,
    failure: failureResult,
    structured: flow(inspectionOutput, encodeWith(ComposeInspectImage.successSchema)),
    summary: encodeJsonWith(InspectionSummarySchema),
    tool: ComposeInspectImage,
    view: LINKED_VIEWS.inspectImage,
  }),
  compose_poll: contentTool({
    ...resultCardOutputs(ComposePoll.successSchema),
    blocks: withoutBlocks,
    failure: failureResult,
    tool: ComposePoll,
    view: withResultCard(LINKED_VIEWS.waitForGeneration, singleSubjects),
  }),
  compose_poll_group: contentTool({
    ...resultCardOutputs(ComposePollGroup.successSchema),
    blocks: ({ view }) => {
      return groupLink(view);
    },
    failure: failureResult,
    tool: ComposePollGroup,
    view: withResultCard(LINKED_VIEWS.pollGroup, groupSubjects),
  }),
  compose_read: contentTool({
    blocks: flow(Struct.get('view'), referenceImages),
    failure: failureResult,
    meta: draftCardMeta,
    structured: flow(Struct.get('view'), referenceOutput, encodeWith(ComposeRead.successSchema)),
    summary: flow(Struct.get('view'), encodeJsonWith(DraftReadSummarySchema)),
    tool: ComposeRead,
    view: withDraftCard(LINKED_VIEWS.read),
  }),
  compose_remove_reference: contentTool({
    ...draftCardOutputs(ComposeRemoveReference.successSchema),
    blocks: withoutBlocks,
    failure: failureResult,
    tool: ComposeRemoveReference,
    view: withDraftCard(PHOTO_VIEWS.removeReference),
  }),
  compose_request_reference: contentTool({
    ...draftCardOutputs(ComposeRequestReference.successSchema),
    blocks: withoutBlocks,
    failure: failureResult,
    tool: ComposeRequestReference,
    view: withDraftCard(PHOTO_VIEWS.requestReference, requestedReferenceSlot),
  }),
  compose_result: contentTool({
    ...resultCardOutputs(ComposeResult.successSchema),
    blocks: ({ view }) => {
      return resultLink(view);
    },
    failure: failureResult,
    tool: ComposeResult,
    view: withResultCard(LINKED_VIEWS.result, singleSubjects),
  }),
  compose_result_chunk: contentTool({
    blocks: withoutBlocks,
    failure: failureResult,
    structured: encodeWith(ComposeResultChunk.successSchema),
    summary: encodeJsonWith(ResultChunkPositionSchema),
    tool: ComposeResultChunk,
    view: LINKED_VIEWS.resultChunk,
  }),
  compose_update: contentTool({
    ...draftCardOutputs(ComposeUpdate.successSchema),
    blocks: withoutBlocks,
    failure: failureResult,
    tool: ComposeUpdate,
    view: withDraftCard(LINKED_VIEWS.update),
  }),
  snapshot_inspect: contentTool({
    blocks: snapshotImages,
    failure: failureResult,
    structured: flow(snapshotInspectionOutput, encodeWith(SnapshotInspect.successSchema)),
    summary: encodeJsonWith(SnapshotPreviewSummariesSchema),
    tool: SnapshotInspect,
    view: SNAPSHOT_TOOL_VIEWS.inspectSnapshots,
  }),
  snapshot_preview: contentTool({
    ...snapshotCardOutputs,
    blocks: withoutBlocks,
    failure: failureResult,
    tool: SnapshotPreview,
    view: SNAPSHOT_TOOL_VIEWS.previewSnapshots,
  }),
});

/**
 * The tools whose results carry images, resource links, a narrower summary or a machine-readable failure.
 */
export const contentTools = Array.match(
  Array.map(CONTENT_TOOL_LAYERS.toEntries(), ([, registered]) => {
    return registered.layer;
  }),
  {
    onEmpty: () => {
      return Layer.empty;
    },
    onNonEmpty: (layers) => {
      return Layer.mergeAll(...layers);
    },
  },
);
