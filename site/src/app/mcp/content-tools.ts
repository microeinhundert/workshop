import { Context, Effect, Function, Layer, Record, Schema } from 'effect';
import { McpSchema, McpServer, Tool } from 'effect/ai';

import type { AuthenticationError } from '@/app/http/errors';
import { attachmentFailureResult, logAttachmentFailed, logAttachmentStarted } from '@/app/mcp/attachment-diagnostics';
import { respond } from '@/app/mcp/mcp-caller';
import { AttachImageInputSchema, ComposeAttachImage, ComposeBulkStatus, ComposeGenerateBulk, ComposePollBulk, ComposeRead, ComposeResult, ComposeResultChunk } from '@/app/mcp/tool-definitions';
import type { Studio } from '@/app/studio-service';
import { LINKED_VIEWS, type LinkedView } from '@/app/views/linked-views';
import type { DraftReadSchema } from '@/features/drafts/model/draft-views';
import { ResultChunkPositionSchema } from '@/features/results/model/result-views';
import { OperationError, type StudioFailure } from '@/shared/model/errors';

/**
 * Publishes every input schema closed and decodes inputs the same way, so hosts and Studio agree that a tool
 * accepts only the properties it declares.
 */
const CLOSED: Schema.ToJsonSchemaOptions & { readonly onExcessProperty: 'error' } = { onExcessProperty: 'error' };

/**
 * A tool definition whose results the server's tool API answers.
 */
type ContentTool = Tool.Tool<string, { readonly failure: Schema.Top; readonly failureMode: Tool.FailureMode; readonly parameters: Schema.Top; readonly success: Schema.Top }>;

/**
 * A failure a tool reports to the model.
 */
type ToolFailure = AuthenticationError | StudioFailure;

/**
 * Encodes a presented value for MCP; an encoding failure means Studio built an invalid value.
 */
type Encode<Presented, Encoded> = (presented: Presented) => Effect.Effect<Encoded, OperationError>;

/**
 * How a tool whose result carries more than JSON answers MCP calls: the schema its input decodes with, the linked
 * view it answers with, its structured content, its JSON text summary, the image or resource-link content that
 * follows the summary, and the error result of a failure.
 */
interface ContentSpec<Input, Value, Presented> {
  readonly blocks: (presented: Presented) => readonly McpSchema.ContentBlock[];
  readonly failure: (error: ToolFailure) => McpSchema.CallToolResult;
  readonly input: Schema.Decoder<Input>;
  readonly structured: Encode<Presented, unknown>;
  readonly summary: Encode<Presented, string>;
  readonly tool: ContentTool;
  readonly view: LinkedView<Input, Value, Presented>;
}

/**
 * Decodes the JSON Schema of a tool's input; a struct's schema always describes an object.
 */
const decodeToolJson = Schema.decodeUnknownEffect(McpSchema.ToolJson);

/**
 * Turns a schema encoding failure into the failure Studio reports for values it cannot present.
 */
const presentationFailure = (cause: Schema.SchemaError) => {
  return OperationError.make({ cause, message: 'Studio could not present the tool result' });
};

/**
 * Encodes values through a codec, reporting a failure as a value Studio cannot present.
 */
const presentingWith = <Type, Encoded>(codec: Schema.Codec<Type, Encoded>) => {
  const encode = Schema.encodeEffect(codec);

  return (value: Type) => {
    return Effect.mapError(encode(value), presentationFailure);
  };
};

/**
 * Encodes values through a schema's JSON codec.
 */
const encodeWith = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return presentingWith(Schema.toCodecJson(schema));
};

/**
 * Encodes values through a schema into JSON text.
 */
const encodeJsonWith = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return presentingWith(Schema.fromJsonString(schema));
};

/**
 * The structured content and text summary of a result sent alike to the model and to the host.
 */
const outputs = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return { structured: encodeWith(schema), summary: encodeJsonWith(schema) };
};

/**
 * A result without content beyond its summary.
 */
const withoutBlocks = Function.constant([]);

/**
 * The error result of a failed call: its message, as the toolkit tools report failures.
 */
const failureResult = (error: ToolFailure) => {
  return McpSchema.CallToolResult.make({ content: [McpSchema.TextContent.make({ text: error.message })], isError: true });
};

/**
 * The `tools/list` entry of a tool, from its definition: closed input schema, output schema, hints and metadata.
 */
const describeTool = Effect.fnUntraced(function* (tool: ContentTool) {
  const inputSchema = yield* Effect.orDie(decodeToolJson(Schema.toJsonSchemaDocument(tool.parametersSchema, CLOSED).schema));

  return McpSchema.Tool.make({
    _meta: Context.getOrUndefined(tool.annotations, Tool.Meta),
    annotations: McpSchema.ToolAnnotations.make({
      destructiveHint: Context.get(tool.annotations, Tool.Destructive),
      idempotentHint: Context.get(tool.annotations, Tool.Idempotent),
      openWorldHint: Context.get(tool.annotations, Tool.OpenWorld),
      readOnlyHint: Context.get(tool.annotations, Tool.Readonly),
    }),
    description: Tool.getDescription(tool),
    inputSchema,
    name: tool.name,
    outputSchema: Schema.toJsonSchemaDocument(tool.successSchema).schema,
  });
});

/**
 * Presents a successful call: the structured content, its summary, then the tool's extra content.
 */
const completeResult = Effect.fnUntraced(function* <Input, Value, Presented>(spec: ContentSpec<Input, Value, Presented>, input: Input) {
  const presented = yield* respond(spec.view, input);
  const structuredContent = yield* spec.structured(presented);
  const text = yield* spec.summary(presented);

  return McpSchema.CallToolResult.make({ content: [McpSchema.TextContent.make({ text }), ...spec.blocks(presented)], structuredContent });
});

/**
 * Answers one call: undecodable input is an invalid-params error, and a failed call an error result.
 */
const handleWith = <Input, Value, Presented>(spec: ContentSpec<Input, Value, Presented>) => {
  const decode = Schema.decodeUnknownEffect(spec.input);

  return Effect.fnUntraced(function* (payload: Schema.Json) {
    const input = yield* Effect.mapError(decode(payload, CLOSED), (error) => {
      return McpSchema.InvalidParams.make({ message: error.message });
    });

    return yield* Effect.match(completeResult(spec, input), { onFailure: spec.failure, onSuccess: Function.identity });
  });
};

/**
 * Registers a tool whose results carry more than JSON through the server's tool API.
 */
const contentTool = <Input, Value, Presented>(spec: ContentSpec<Input, Value, Presented>) => {
  return Layer.effectDiscard(
    Effect.gen(function* () {
      const server = yield* McpServer.McpServer;
      const tool = yield* describeTool(spec.tool);

      yield* server.addTool({ annotations: spec.tool.annotations, handle: handleWith(spec), tool });
    }),
  );
};

/**
 * A resource link to the private page of a generation group.
 */
const groupLink = (group: { readonly view_url: string }) => {
  return [
    McpSchema.ResourceLink.make({
      description: 'Open this private generation group to preview and download each original image.',
      mimeType: 'text/html',
      name: 'flux-generation-group',
      uri: group.view_url,
    }),
  ];
};

/**
 * A resource link to the private detail page of a finished result.
 */
const resultLink = (stored: { readonly result: { readonly view_url: string } }) => {
  return [
    McpSchema.ResourceLink.make({
      description: 'Open the private Studio detail page to preview and download the completed image.',
      mimeType: 'text/html',
      name: 'flux-composition',
      uri: stored.result.view_url,
    }),
  ];
};

/**
 * Inline image content for a read draft, so the model can see the saved references.
 */
const referenceImages = (draft: typeof DraftReadSchema.Type) => {
  return Record.collect(draft.images, (_slot, image) => {
    return McpSchema.ImageContent.make({ data: image.data, mimeType: image.mime });
  });
};

/**
 * Attaches a chat photo, logging the shape of its file input and, on failure, the attachment diagnostics.
 */
const attachImage = Effect.fnUntraced(function* (studio: Studio, input: typeof AttachImageInputSchema.Type) {
  yield* logAttachmentStarted(input.file);

  return yield* LINKED_VIEWS.attachImage.run(studio, input).pipe(Effect.tapError(logAttachmentFailed));
});

/**
 * The tools whose results carry images, resource links, a narrower summary or a machine-readable failure.
 */
export const contentTools = Layer.mergeAll(
  contentTool({
    ...outputs(ComposeAttachImage.successSchema),
    blocks: withoutBlocks,
    failure: attachmentFailureResult,
    input: AttachImageInputSchema,
    tool: ComposeAttachImage,
    view: { ...LINKED_VIEWS.attachImage, run: attachImage },
  }),
  contentTool({ ...outputs(ComposeRead.successSchema), blocks: referenceImages, failure: failureResult, input: ComposeRead.parametersSchema, tool: ComposeRead, view: LINKED_VIEWS.read }),
  contentTool({ ...outputs(ComposeResult.successSchema), blocks: resultLink, failure: failureResult, input: ComposeResult.parametersSchema, tool: ComposeResult, view: LINKED_VIEWS.result }),
  contentTool({
    blocks: withoutBlocks,
    failure: failureResult,
    input: ComposeResultChunk.parametersSchema,
    structured: encodeWith(ComposeResultChunk.successSchema),
    summary: encodeJsonWith(ResultChunkPositionSchema),
    tool: ComposeResultChunk,
    view: LINKED_VIEWS.resultChunk,
  }),
  contentTool({
    ...outputs(ComposeGenerateBulk.successSchema),
    blocks: groupLink,
    failure: failureResult,
    input: ComposeGenerateBulk.parametersSchema,
    tool: ComposeGenerateBulk,
    view: LINKED_VIEWS.submitGroup,
  }),
  contentTool({
    ...outputs(ComposeBulkStatus.successSchema),
    blocks: groupLink,
    failure: failureResult,
    input: ComposeBulkStatus.parametersSchema,
    tool: ComposeBulkStatus,
    view: LINKED_VIEWS.groupStatus,
  }),
  contentTool({ ...outputs(ComposePollBulk.successSchema), blocks: groupLink, failure: failureResult, input: ComposePollBulk.parametersSchema, tool: ComposePollBulk, view: LINKED_VIEWS.pollGroup }),
);
