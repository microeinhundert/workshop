import { Effect, flow, Layer } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import { attachmentFailureResult, logAttachmentFailed, logAttachmentStarted } from '#src/app/mcp/attachment-diagnostics.ts';
import { groupLink, inspectionImage, referenceImages, resultLink } from '#src/app/mcp/content-blocks.ts';
import { contentTool, encodeJsonWith, encodeWith, failureResult, outputs, withoutBlocks } from '#src/app/mcp/content-tool.ts';
import { inspectionOutput } from '#src/app/mcp/inspection-output.ts';
import { referenceOutput } from '#src/app/mcp/reference-output.ts';
import {
  ComposeAttachImage,
  ComposeAttachImageUrl,
  ComposeGenerateGroup,
  ComposeGroupStatus,
  ComposeInspectImage,
  ComposePollGroup,
  ComposeRead,
  ComposeResult,
  ComposeResultChunk,
} from '#src/app/mcp/tool-definitions.ts';
import { LINKED_VIEWS } from '#src/app/views/linked-views.ts';
import type { AttachmentRequest, WebAttachmentRequest } from '#src/features/drafts/model/attachment-request.ts';
import { DraftReadSummarySchema } from '#src/features/drafts/model/draft-views.ts';
import { InspectionSummarySchema } from '#src/features/results/model/inspection-image.ts';
import { ResultChunkPositionSchema } from '#src/features/results/model/result-views.ts';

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
 * The tools whose results carry images, resource links, a narrower summary or a machine-readable failure.
 */
export const contentTools = Layer.mergeAll(
  contentTool({
    blocks: inspectionImage,
    failure: failureResult,
    structured: flow(inspectionOutput, encodeWith(ComposeInspectImage.successSchema)),
    summary: encodeJsonWith(InspectionSummarySchema),
    tool: ComposeInspectImage,
    view: LINKED_VIEWS.inspectImage,
  }),
  contentTool({
    ...outputs(ComposeAttachImage.successSchema),
    blocks: withoutBlocks,
    failure: attachmentFailureResult,
    tool: ComposeAttachImage,
    view: {
      ...LINKED_VIEWS.attachImage,
      run: attachImage,
    },
  }),
  contentTool({
    ...outputs(ComposeAttachImageUrl.successSchema),
    blocks: withoutBlocks,
    failure: attachmentFailureResult,
    tool: ComposeAttachImageUrl,
    view: {
      ...LINKED_VIEWS.attachWebImage,
      run: attachWebImage,
    },
  }),
  contentTool({
    blocks: referenceImages,
    failure: failureResult,
    structured: flow(referenceOutput, encodeWith(ComposeRead.successSchema)),
    summary: encodeJsonWith(DraftReadSummarySchema),
    tool: ComposeRead,
    view: LINKED_VIEWS.read,
  }),
  contentTool({
    ...outputs(ComposeResult.successSchema),
    blocks: resultLink,
    failure: failureResult,
    tool: ComposeResult,
    view: LINKED_VIEWS.result,
  }),
  contentTool({
    blocks: withoutBlocks,
    failure: failureResult,
    structured: encodeWith(ComposeResultChunk.successSchema),
    summary: encodeJsonWith(ResultChunkPositionSchema),
    tool: ComposeResultChunk,
    view: LINKED_VIEWS.resultChunk,
  }),
  contentTool({
    ...outputs(ComposeGenerateGroup.successSchema),
    blocks: groupLink,
    failure: failureResult,
    tool: ComposeGenerateGroup,
    view: LINKED_VIEWS.submitGroup,
  }),
  contentTool({
    ...outputs(ComposeGroupStatus.successSchema),
    blocks: groupLink,
    failure: failureResult,
    tool: ComposeGroupStatus,
    view: LINKED_VIEWS.groupStatus,
  }),
  contentTool({
    ...outputs(ComposePollGroup.successSchema),
    blocks: groupLink,
    failure: failureResult,
    tool: ComposePollGroup,
    view: LINKED_VIEWS.pollGroup,
  }),
);
