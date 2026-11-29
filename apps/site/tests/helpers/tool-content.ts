import { Array, Effect, Option, pipe, Schema } from 'effect';
import { McpSchema } from 'effect/ai';

import { AttachmentFailureContentSchema } from '#src/app/mcp/attachment-diagnostics.ts';
import { StoredResultSchema } from '#src/features/generations/model/generation-views.ts';
import type { ToolSuccess } from '#tests/helpers/tool-success.ts';

/**
 * Whether a poll outcome carries the stored result of a ready generation.
 */
const isStoredResult = Schema.is(StoredResultSchema);

/**
 * Decodes the machine-readable error of a failed attachment.
 */
const decodeAttachmentFailure = Schema.decodeUnknownEffect(AttachmentFailureContentSchema);

/**
 * The text of a result's first content block, which is the summary of a successful call and the message of a failed
 * one.
 */
export const summaryText = (result: McpSchema.CallToolResult) => {
  return pipe(
    Array.head(result.content),
    Option.filter(Schema.is(McpSchema.TextContent)),
    Option.match({
      onNone: () => {
        return Effect.die('The result does not start with a text block');
      },
      onSome: (first) => {
        return Effect.succeed(first.text);
      },
    }),
  );
};

/**
 * The content blocks of a result that a content block schema accepts, such as its images or resource links.
 */
export const blocksOf = <Block extends McpSchema.ContentBlock>(result: McpSchema.CallToolResult, schema: Schema.Schema<Block>) => {
  return Array.filter(result.content, Schema.is(schema));
};

/**
 * The ready outcome of a poll; a generation that is not ready yet fails the test loudly.
 */
export const readyOutcome = (outcome: ToolSuccess<'compose_poll'>) => {
  if (!isStoredResult(outcome)) {
    return Effect.die(`The generation is ${outcome.status}, not Ready`);
  }

  return Effect.succeed(outcome);
};

/**
 * The machine-readable error a failed attachment reports in its structured content.
 */
export const attachmentFailureOf = Effect.fn('attachmentFailureOf')(function* (result: McpSchema.CallToolResult) {
  const { error } = yield* decodeAttachmentFailure(result.structuredContent);

  return error;
});
