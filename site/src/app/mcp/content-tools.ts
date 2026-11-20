import { Effect, Layer } from 'effect';

import type { Studio } from '@/app/lib/studio-service';
import { attachmentFailureResult, logAttachmentFailed, logAttachmentStarted } from '@/app/mcp/attachment-diagnostics';
import { groupLink, referenceImages, resultLink } from '@/app/mcp/content-blocks';
import { contentTool, encodeJsonWith, encodeWith, failureResult, outputs, withoutBlocks } from '@/app/mcp/content-tool';
import { ComposeAttachImage, ComposeBulkStatus, ComposeGenerateBulk, ComposePollBulk, ComposeRead, ComposeResult, ComposeResultChunk } from '@/app/mcp/tool-definitions';
import { LINKED_VIEWS } from '@/app/views/linked-views';
import type { AttachmentRequest } from '@/features/drafts/model/attachment-request';
import { ResultChunkPositionSchema } from '@/features/results/model/result-views';

/**
 * Attaches a chat photo, logging the shape of its file input and, on failure, the attachment diagnostics.
 */
const attachImage = Effect.fnUntraced(function* (studio: Studio, request: AttachmentRequest) {
  yield* logAttachmentStarted(request.file);

  return yield* LINKED_VIEWS.attachImage.run(studio, request).pipe(Effect.tapError(logAttachmentFailed));
});

/**
 * The tools whose results carry images, resource links, a narrower summary or a machine-readable failure.
 */
export const contentTools = Layer.mergeAll(
  contentTool({
    ...outputs(ComposeAttachImage.successSchema),
    blocks: withoutBlocks,
    failure: attachmentFailureResult,
    tool: ComposeAttachImage,
    view: { ...LINKED_VIEWS.attachImage, run: attachImage },
  }),
  contentTool({ ...outputs(ComposeRead.successSchema), blocks: referenceImages, failure: failureResult, tool: ComposeRead, view: LINKED_VIEWS.read }),
  contentTool({ ...outputs(ComposeResult.successSchema), blocks: resultLink, failure: failureResult, tool: ComposeResult, view: LINKED_VIEWS.result }),
  contentTool({
    blocks: withoutBlocks,
    failure: failureResult,
    structured: encodeWith(ComposeResultChunk.successSchema),
    summary: encodeJsonWith(ResultChunkPositionSchema),
    tool: ComposeResultChunk,
    view: LINKED_VIEWS.resultChunk,
  }),
  contentTool({
    ...outputs(ComposeGenerateBulk.successSchema),
    blocks: groupLink,
    failure: failureResult,
    tool: ComposeGenerateBulk,
    view: LINKED_VIEWS.submitGroup,
  }),
  contentTool({
    ...outputs(ComposeBulkStatus.successSchema),
    blocks: groupLink,
    failure: failureResult,
    tool: ComposeBulkStatus,
    view: LINKED_VIEWS.groupStatus,
  }),
  contentTool({ ...outputs(ComposePollBulk.successSchema), blocks: groupLink, failure: failureResult, tool: ComposePollBulk, view: LINKED_VIEWS.pollGroup }),
);
