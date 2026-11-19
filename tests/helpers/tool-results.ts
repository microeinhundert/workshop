import { Array, Effect, Schema } from 'effect';
import { McpSchema } from 'effect/ai';

import { AttachmentFailureContentSchema } from '@/app/mcp/attachment-diagnostics';
import {
  ComposeAttachImage,
  ComposeBulkStatus,
  ComposeCreate,
  ComposeDeleteBulk,
  ComposeDeleteGeneration,
  ComposeEdit,
  ComposeGenerate,
  ComposeGenerateBulk,
  ComposeGenerations,
  ComposeHistory,
  ComposeOpen,
  ComposePoll,
  ComposePollBulk,
  ComposeRead,
  ComposeRemoveReference,
  ComposeResult,
  ComposeResultChunk,
  ComposeStatus,
  ComposeUpdate,
} from '@/app/mcp/tool-definitions';
import { StoredResultSchema } from '@/features/generations/model/generation-views';

/**
 * Every public tool by the name a test calls it with.
 */
const TOOLS = {
  compose_attach_image: ComposeAttachImage,
  compose_bulk_status: ComposeBulkStatus,
  compose_create: ComposeCreate,
  compose_delete_bulk: ComposeDeleteBulk,
  compose_delete_generation: ComposeDeleteGeneration,
  compose_edit: ComposeEdit,
  compose_generate: ComposeGenerate,
  compose_generate_bulk: ComposeGenerateBulk,
  compose_generations: ComposeGenerations,
  compose_history: ComposeHistory,
  compose_open: ComposeOpen,
  compose_poll: ComposePoll,
  compose_poll_bulk: ComposePollBulk,
  compose_read: ComposeRead,
  compose_remove_reference: ComposeRemoveReference,
  compose_result: ComposeResult,
  compose_result_chunk: ComposeResultChunk,
  compose_status: ComposeStatus,
  compose_update: ComposeUpdate,
};

/**
 * The name of a public tool.
 */
export type ToolName = keyof typeof TOOLS;

/**
 * The structured content a tool answers a successful call with, as its success schema decodes it.
 */
export type ToolSuccess<Name extends ToolName> = (typeof TOOLS)[Name]['successSchema']['Type'];

/**
 * Decodes the structured content of each tool's successful result through that tool's success schema.
 */
type SuccessDecoders = { readonly [Name in ToolName]: (result: McpSchema.CallToolResult) => Effect.Effect<ToolSuccess<Name>, Schema.SchemaError> };

/**
 * Decodes a result's structured content through the JSON codec of a tool's success schema.
 */
const structuredContentOf = <Success extends Schema.Top & { readonly DecodingServices: never }>(tool: { readonly successSchema: Success }) => {
  const decode = Schema.decodeUnknownEffect(Schema.toCodecJson(tool.successSchema));

  return (result: McpSchema.CallToolResult) => {
    return decode(result.structuredContent);
  };
};

/**
 * The structured content decoder of every public tool.
 */
const SUCCESS_DECODERS: SuccessDecoders = {
  compose_attach_image: structuredContentOf(TOOLS.compose_attach_image),
  compose_bulk_status: structuredContentOf(TOOLS.compose_bulk_status),
  compose_create: structuredContentOf(TOOLS.compose_create),
  compose_delete_bulk: structuredContentOf(TOOLS.compose_delete_bulk),
  compose_delete_generation: structuredContentOf(TOOLS.compose_delete_generation),
  compose_edit: structuredContentOf(TOOLS.compose_edit),
  compose_generate: structuredContentOf(TOOLS.compose_generate),
  compose_generate_bulk: structuredContentOf(TOOLS.compose_generate_bulk),
  compose_generations: structuredContentOf(TOOLS.compose_generations),
  compose_history: structuredContentOf(TOOLS.compose_history),
  compose_open: structuredContentOf(TOOLS.compose_open),
  compose_poll: structuredContentOf(TOOLS.compose_poll),
  compose_poll_bulk: structuredContentOf(TOOLS.compose_poll_bulk),
  compose_read: structuredContentOf(TOOLS.compose_read),
  compose_remove_reference: structuredContentOf(TOOLS.compose_remove_reference),
  compose_result: structuredContentOf(TOOLS.compose_result),
  compose_result_chunk: structuredContentOf(TOOLS.compose_result_chunk),
  compose_status: structuredContentOf(TOOLS.compose_status),
  compose_update: structuredContentOf(TOOLS.compose_update),
};

/**
 * Decodes the structured content of a successful call of the named tool.
 */
export const decodeToolSuccess = <Name extends ToolName>(name: Name, result: McpSchema.CallToolResult) => {
  const decode: SuccessDecoders[Name] = SUCCESS_DECODERS[name];

  return decode(result);
};

/**
 * A JSON-RPC error reply of the MCP endpoint.
 */
const McpErrorReplySchema = Schema.Struct({ code: Schema.Finite, message: Schema.String });

/**
 * A JSON-RPC reply of the MCP endpoint: a result, whose shape depends on the method, or an error.
 */
export const McpReplySchema = Schema.Struct({ error: Schema.optionalKey(McpErrorReplySchema), result: Schema.optionalKey(Schema.Json) });

/**
 * A JSON-RPC reply of the MCP endpoint.
 */
export type McpReply = typeof McpReplySchema.Type;

/**
 * Decodes the result of a JSON-RPC reply through the schema of its method's result; a reply without a result fails
 * the test loudly.
 */
export const decodeReplyResult = Effect.fn('decodeReplyResult')(function* <Result, Encoded>(reply: McpReply, schema: Schema.Codec<Result, Encoded>) {
  if (reply.result === undefined) {
    return yield* Effect.die(`MCP request failed: ${reply.error?.message ?? 'no result'}`);
  }

  return yield* Schema.decodeUnknownEffect(schema)(reply.result);
});

/**
 * The text of a result's first content block, which is the summary of a successful call and the message of a failed
 * one.
 */
export const summaryText = (result: McpSchema.CallToolResult) => {
  const [first] = result.content;

  if (!Schema.is(McpSchema.TextContent)(first)) {
    return Effect.die('The result does not start with a text block');
  }

  return Effect.succeed(first.text);
};

/**
 * The content blocks of a result that a content block schema accepts, such as its images or resource links.
 */
export const blocksOf = <Block extends McpSchema.ContentBlock>(result: McpSchema.CallToolResult, schema: Schema.Schema<Block>) => {
  return Array.filter(result.content, Schema.is(schema));
};

/**
 * Whether a poll outcome carries the stored result of a ready generation.
 */
const isStoredResult = Schema.is(StoredResultSchema);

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
 * Decodes the machine-readable error of a failed attachment.
 */
const decodeAttachmentFailure = Schema.decodeUnknownEffect(AttachmentFailureContentSchema);

/**
 * The machine-readable error a failed attachment reports in its structured content.
 */
export const attachmentFailureOf = Effect.fn('attachmentFailureOf')(function* (result: McpSchema.CallToolResult) {
  const { error } = yield* decodeAttachmentFailure(result.structuredContent);

  return error;
});

/**
 * The outcome of a poll that found its generation not ready; a ready generation fails the test loudly.
 */
export const pendingOutcome = (outcome: ToolSuccess<'compose_poll'>) => {
  if (isStoredResult(outcome)) {
    return Effect.die('The generation is unexpectedly Ready');
  }

  return Effect.succeed(outcome);
};
