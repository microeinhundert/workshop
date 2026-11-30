import { LookupTable } from '@studio/effect-kit';
import { Array, Effect, flow, Layer, Tuple } from 'effect';
import type { McpServer } from 'effect/ai';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { attachmentFailureResult, logAttachmentFailed, logAttachmentStarted } from '#src/app/mcp/attachment-diagnostics.ts';
import { groupLink, inspectionImage, referenceImages, resultLink, snapshotImages } from '#src/app/mcp/content-blocks.ts';
import { contentTool, encodeJsonWith, encodeWith, failureResult, outputs, withoutBlocks } from '#src/app/mcp/content-tool.ts';
import { inspectionOutput } from '#src/app/mcp/inspection-output.ts';
import { referenceOutput } from '#src/app/mcp/reference-output.ts';
import { snapshotInspectionOutput } from '#src/app/mcp/snapshot-inspection-output.ts';
import { SnapshotInspect } from '#src/app/mcp/snapshot-tool-definitions.ts';
import { ComposeAttachImage, ComposeAttachImageUrl, ComposeGenerateGroup, ComposeGroupStatus, ComposeInspectImage, ComposePollGroup, ComposeRead, ComposeResult, ComposeResultChunk } from '#src/app/mcp/tool-definitions.ts';
import type { ContentToolkit } from '#src/app/mcp/tool-registry.ts';
import { LINKED_VIEWS } from '#src/app/views/linked-views.ts';
import { SNAPSHOT_TOOL_VIEWS } from '#src/app/views/snapshot-tool-views.ts';
import type { AttachmentRequest, WebAttachmentRequest } from '#src/features/drafts/model/attachment-request.ts';
import { DraftReadSummarySchema } from '#src/features/drafts/model/draft-views.ts';
import { InspectionSummarySchema } from '#src/features/results/model/inspection-image.ts';
import { ResultChunkPositionSchema } from '#src/features/results/model/result-views.ts';
import { SnapshotPreviewSummariesSchema } from '#src/features/snapshots/model/snapshot-preview.ts';

/**
 * Attaches a chat photo, logging the shape of its file input and, on failure, the attachment diagnostics.
 */
const attachImage = Effect.fnUntraced(function* (studio: Studio, request: AttachmentRequest) {
  yield* logAttachmentStarted(request.file);

  return yield* LINKED_VIEWS.attachImage.run(studio, request).pipe(Effect.tapError(logAttachmentFailed));
});

/**
 * Attaches a public web image, logging the attachment diagnostics on failure.
 */
const attachWebImage = (studio: Studio, request: WebAttachmentRequest) => {
  return LINKED_VIEWS.attachWebImage.run(studio, request).pipe(Effect.tapError(logAttachmentFailed));
};

/**
 * The name of a content tool.
 */
type ContentToolName = keyof typeof ContentToolkit.tools;

/**
 * The handler of a content tool: it registers the tool on the MCP server.
 */
type ContentToolLayer = Layer.Layer<never, never, McpServer.McpServer>;

/**
 * The handler of every content tool by its name, so a tool listed in `ContentToolkit` without one fails to compile.
 */
const CONTENT_TOOL_LAYERS = LookupTable.make<ContentToolName, ContentToolLayer>({
  compose_attach_image: contentTool({
    ...outputs(ComposeAttachImage.successSchema),
    blocks: withoutBlocks,
    failure: attachmentFailureResult,
    tool: ComposeAttachImage,
    view: {
      ...LINKED_VIEWS.attachImage,
      run: attachImage,
    },
  }),
  compose_attach_image_url: contentTool({
    ...outputs(ComposeAttachImageUrl.successSchema),
    blocks: withoutBlocks,
    failure: attachmentFailureResult,
    tool: ComposeAttachImageUrl,
    view: {
      ...LINKED_VIEWS.attachWebImage,
      run: attachWebImage,
    },
  }),
  compose_generate_group: contentTool({
    ...outputs(ComposeGenerateGroup.successSchema),
    blocks: groupLink,
    failure: failureResult,
    tool: ComposeGenerateGroup,
    view: LINKED_VIEWS.submitGroup,
  }),
  compose_group_status: contentTool({
    ...outputs(ComposeGroupStatus.successSchema),
    blocks: groupLink,
    failure: failureResult,
    tool: ComposeGroupStatus,
    view: LINKED_VIEWS.groupStatus,
  }),
  compose_inspect_image: contentTool({
    blocks: inspectionImage,
    failure: failureResult,
    structured: flow(inspectionOutput, encodeWith(ComposeInspectImage.successSchema)),
    summary: encodeJsonWith(InspectionSummarySchema),
    tool: ComposeInspectImage,
    view: LINKED_VIEWS.inspectImage,
  }),
  compose_poll_group: contentTool({
    ...outputs(ComposePollGroup.successSchema),
    blocks: groupLink,
    failure: failureResult,
    tool: ComposePollGroup,
    view: LINKED_VIEWS.pollGroup,
  }),
  compose_read: contentTool({
    blocks: referenceImages,
    failure: failureResult,
    structured: flow(referenceOutput, encodeWith(ComposeRead.successSchema)),
    summary: encodeJsonWith(DraftReadSummarySchema),
    tool: ComposeRead,
    view: LINKED_VIEWS.read,
  }),
  compose_result: contentTool({
    ...outputs(ComposeResult.successSchema),
    blocks: resultLink,
    failure: failureResult,
    tool: ComposeResult,
    view: LINKED_VIEWS.result,
  }),
  compose_result_chunk: contentTool({
    blocks: withoutBlocks,
    failure: failureResult,
    structured: encodeWith(ComposeResultChunk.successSchema),
    summary: encodeJsonWith(ResultChunkPositionSchema),
    tool: ComposeResultChunk,
    view: LINKED_VIEWS.resultChunk,
  }),
  snapshot_inspect: contentTool({
    blocks: snapshotImages,
    failure: failureResult,
    structured: flow(snapshotInspectionOutput, encodeWith(SnapshotInspect.successSchema)),
    summary: encodeJsonWith(SnapshotPreviewSummariesSchema),
    tool: SnapshotInspect,
    view: SNAPSHOT_TOOL_VIEWS.inspectSnapshots,
  }),
});

/**
 * The tools whose results carry images, resource links, a narrower summary or a machine-readable failure.
 */
export const contentTools = Array.match(Array.map(CONTENT_TOOL_LAYERS.toEntries(), Tuple.get(1)), {
  onEmpty: () => {
    return Layer.empty;
  },
  onNonEmpty: (layers) => {
    return Layer.mergeAll(...layers);
  },
});
