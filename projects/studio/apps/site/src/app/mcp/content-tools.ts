import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Effect, flow, Function, Layer, Struct } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { attachmentFailureResult, logAttachmentFailed, logAttachmentStarted } from '#src/app/mcp/attachment-diagnostics.ts';
import { groupLink, referenceImages, resultLink, snapshotImages } from '#src/app/mcp/content-blocks.ts';
import { contentTool, failureResult, outputs, type RegisteredContentTool, withoutBlocks } from '#src/app/mcp/content-tool.ts';
import { draftCardOutputs } from '#src/app/mcp/draft-card-outputs.ts';
import { resultCardOutputs } from '#src/app/mcp/result-card-outputs.ts';
import { snapshotCardOutputs } from '#src/app/mcp/snapshot-card-outputs.ts';
import { ComposeAttachSnapshot, SnapshotInspect, SnapshotPreview } from '#src/app/mcp/snapshot-tool-definitions.ts';
import {
  ComposeAttachImage,
  ComposeAttachImageUrl,
  ComposeCreate,
  ComposeDraftState,
  ComposeGenerateGroup,
  ComposeGroupStatus,
  ComposePoll,
  ComposePollGroup,
  ComposeRead,
  ComposeRemoveReference,
  ComposeRequestReference,
  ComposeResult,
  ComposeUpdate,
} from '#src/app/mcp/tool-definitions.ts';
import type { ContentToolkit } from '#src/app/mcp/tool-registry.ts';
import { withDraftCard } from '#src/app/views/draft-card-view.ts';
import { LINKED_VIEWS } from '#src/app/views/linked-views.ts';
import { PHOTO_VIEWS } from '#src/app/views/photo-views.ts';
import { type CardSubject, withResultCard } from '#src/app/views/result-card-view.ts';
import { SNAPSHOT_TOOL_VIEWS } from '#src/app/views/snapshot-tool-views.ts';
import type { AttachmentRequest, WebAttachmentRequest } from '#src/features/drafts/model/attachment-request.ts';
import { requestedReferenceSlot } from '#src/features/drafts/model/upload-slot.ts';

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
 * The draft card of a tool that saves or reads the draft's reference images: its thumbnails are for the model, which
 * ChatGPT hands no image content of a tool result.
 */
const SHARING_THUMBNAILS = {
  sharesThumbnails: true,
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
    view: withDraftCard(
      {
        ...PHOTO_VIEWS.attachImage,
        run: attachImage,
      },
      SHARING_THUMBNAILS,
    ),
  }),
  compose_attach_image_url: contentTool({
    ...draftCardOutputs(ComposeAttachImageUrl.successSchema),
    blocks: withoutBlocks,
    failure: attachmentFailureResult,
    tool: ComposeAttachImageUrl,
    view: withDraftCard(
      {
        ...PHOTO_VIEWS.attachWebImage,
        run: attachWebImage,
      },
      SHARING_THUMBNAILS,
    ),
  }),
  compose_attach_snapshot: contentTool({
    ...draftCardOutputs(ComposeAttachSnapshot.successSchema),
    blocks: withoutBlocks,
    failure: failureResult,
    tool: ComposeAttachSnapshot,
    view: withDraftCard(SNAPSHOT_TOOL_VIEWS.attachSnapshot, SHARING_THUMBNAILS),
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
    ...draftCardOutputs(ComposeRead.successSchema),
    blocks: flow(Struct.get('view'), referenceImages),
    failure: failureResult,
    tool: ComposeRead,
    view: withDraftCard(LINKED_VIEWS.read, SHARING_THUMBNAILS),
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
    view: withDraftCard(PHOTO_VIEWS.requestReference, {
      requestedUpload: requestedReferenceSlot,
    }),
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
  compose_update: contentTool({
    ...draftCardOutputs(ComposeUpdate.successSchema),
    blocks: withoutBlocks,
    failure: failureResult,
    tool: ComposeUpdate,
    view: withDraftCard(LINKED_VIEWS.update),
  }),
  snapshot_inspect: contentTool({
    ...outputs(SnapshotInspect.successSchema),
    blocks: snapshotImages,
    failure: failureResult,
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
    onEmpty: Function.constant(Layer.empty),
    onNonEmpty: (layers) => {
      return Layer.mergeAll(...layers);
    },
  },
);
