import { Array, Context, Effect, flow, Function, JsonPointer, type JsonSchema, Layer, Option, pipe, Predicate, Record, Schema, String } from 'effect';
import { McpSchema, McpServer, Tool } from 'effect/ai';

import type { AuthenticationError } from '#src/app/http/inbound-failures.ts';
import type { StudioRequirements } from '#src/app/lib/studio-requirements.ts';
import { asCaller, respond } from '#src/app/mcp/mcp-caller.ts';
import type { LinkedView } from '#src/app/views/linked-view.ts';
import type { Viewer } from '#src/app/views/viewer.ts';
import { OperationError, type StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * Publishes every input schema closed and decodes inputs the same way, so hosts and Studio agree that a tool
 * accepts only the properties it declares.
 */
const CLOSED: Schema.ToJsonSchemaOptions & {
  readonly onExcessProperty: 'error';
} = {
  onExcessProperty: 'error',
};

/**
 * A tool definition whose results the server's tool API answers.
 */
type ContentTool<Name extends string = string> = Tool.Tool<
  Name,
  {
    readonly failure: Schema.Top;
    readonly failureMode: Tool.FailureMode;
    readonly parameters: Schema.Top;
    readonly success: Schema.Top;
  }
>;

/**
 * A failure a tool reports to the model.
 */
type ToolFailure = AuthenticationError | StudioFailure;

/**
 * Encodes a presented value for MCP; an encoding failure means Studio built an invalid value.
 */
type Encode<Presented, Encoded> = (presented: Presented) => Effect.Effect<Encoded, OperationError>;

/**
 * How a tool whose result carries more than JSON answers MCP calls: the linked view it answers with, whose input
 * schema decodes the call's arguments, its structured content, its JSON text summary, the image or resource-link
 * content that follows the summary, and the error result of a failure.
 */
interface ContentSpec<Input, Value, Presented, Name extends string = string> {
  readonly blocks: (presented: Presented) => readonly McpSchema.ContentBlock[];
  readonly failure: (error: ToolFailure) => McpSchema.CallToolResult;
  readonly meta?: (presented: Presented) => Effect.Effect<Schema.Json, StudioFailure, StudioRequirements | Viewer>;
  readonly structured: Encode<Presented, unknown>;
  readonly summary: Encode<Presented, string>;
  readonly tool: ContentTool<Name>;
  readonly view: LinkedView<Input, Value, Presented>;
}

/**
 * A content tool registered on the server: its name, typed as the literal name of its definition, and the layer that
 * registers it, so a table of them keyed by name can require each key to hold the tool of that name.
 */
export interface RegisteredContentTool<Name extends string> {
  readonly layer: Layer.Layer<never, never, McpServer.McpServer>;
  readonly name: Name;
}

/**
 * Decodes the JSON Schema of a tool's input; a struct's schema always describes an object.
 */
const decodeToolJson = Schema.decodeUnknownEffect(McpSchema.ToolJson);

/**
 * Turns a schema encoding failure into the failure Studio reports for values it cannot present.
 */
const presentationFailure = (cause: Schema.SchemaError) => {
  return OperationError.make({
    cause,
    message: 'Studio could not present the tool result',
  });
};

/**
 * Reads the `_meta` a tool's meta step produced as the JSON object a result carries it as, which the host hands the
 * widget and never the model; a value that is no object is one Studio cannot present.
 */
const decodeResultMeta = flow(Schema.decodeUnknownEffect(Schema.Record(Schema.String, Schema.Json)), Effect.mapError(presentationFailure));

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
export const encodeWith = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return presentingWith(Schema.toCodecJson(schema));
};

/**
 * Encodes values through a schema into JSON text.
 */
export const encodeJsonWith = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return presentingWith(Schema.fromJsonString(schema));
};

/**
 * The structured content and text summary of a result sent alike to the model and to the host.
 */
export const outputs = <Type, Encoded>(schema: Schema.Codec<Type, Encoded>) => {
  return {
    structured: encodeWith(schema),
    summary: encodeJsonWith(schema),
  };
};

/**
 * A result without content beyond its summary.
 */
export const withoutBlocks = Function.constant([]);

/**
 * The error result of a failed call: its message, as the toolkit tools report failures.
 */
export const failureResult = (error: ToolFailure) => {
  return McpSchema.CallToolResult.make({
    content: [
      McpSchema.TextContent.make({
        text: error.message,
      }),
    ],
    isError: true,
  });
};

/**
 * Encodes JSON Schema as its JSON text; a schema is plain JSON, so a failure is a defect.
 */
const encodeJsonText = flow(Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown)), Effect.orDie);

/**
 * The name of the definition a JSON Schema is, when all it does is reference one under `$defs`.
 */
const referencedDefinition = (schema: JsonSchema.JsonSchema) => {
  return Option.fromUndefinedOr(schema.$ref).pipe(Option.filter(Predicate.isString), Option.flatMapNullishOr(JsonPointer.parseUriFragment), Option.flatMap(Array.get(1)));
};

/**
 * A JSON Schema document whose root is written out: MCP requires an object at the root, so a named shape that is the
 * whole schema is written there instead of referenced. Its definition leaves `$defs` unless the schema references it
 * again further down.
 */
const withWrittenRoot = Effect.fnUntraced(function* (document: JsonSchema.Document<'draft-2020-12'>) {
  const name = referencedDefinition(document.schema);

  const root = Option.flatMap(name, (key) => {
    return Record.get(document.definitions, key);
  });

  if (Option.isNone(name) || Option.isNone(root)) {
    return document;
  }

  const others = Record.remove(document.definitions, name.value);
  const text = yield* encodeJsonText([root.value, others]);
  const reference = yield* encodeJsonText(document.schema.$ref);

  if (pipe(text, String.includes(reference))) {
    return {
      definitions: document.definitions,
      schema: root.value,
    };
  }

  return {
    definitions: others,
    schema: root.value,
  };
});

/**
 * The JSON Schema of a tool's input or output: the schema with the shapes it names, such as a stage option, defined
 * once under `$defs` and referenced wherever they occur.
 */
const jsonSchemaOf = Effect.fnUntraced(function* (schema: Schema.Top, options?: Schema.ToJsonSchemaOptions) {
  const document = yield* withWrittenRoot(Schema.toJsonSchemaDocument(schema, options));

  if (Record.isEmptyReadonlyRecord(document.definitions)) {
    return document.schema;
  }

  return {
    ...document.schema,
    $defs: document.definitions,
  };
});

/**
 * The `tools/list` entry of a tool, from its definition: closed input schema, output schema, hints and metadata.
 */
const describeTool = Effect.fnUntraced(function* (tool: ContentTool) {
  const published = yield* jsonSchemaOf(tool.parametersSchema, CLOSED);
  const inputSchema = yield* Effect.orDie(decodeToolJson(published));
  const outputSchema = yield* jsonSchemaOf(tool.successSchema);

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
    outputSchema,
  });
});

/**
 * The `_meta` of a call's result, which reaches the widget alone: what the tool's meta step reads as the caller of the
 * request, none for a tool without one.
 */
const metaOf = Effect.fnUntraced(function* <Input, Value, Presented>(spec: ContentSpec<Input, Value, Presented>, presented: Presented) {
  if (Predicate.isUndefined(spec.meta)) {
    return Option.none();
  }

  const meta = yield* asCaller(spec.meta(presented));
  const decoded = yield* decodeResultMeta(meta);

  return Option.some(decoded);
});

/**
 * Presents a successful call: the structured content, its summary, then the tool's extra content.
 */
const completeResult = Effect.fnUntraced(function* <Input, Value, Presented>(spec: ContentSpec<Input, Value, Presented>, input: Input) {
  const presented = yield* respond(spec.view, input);
  const structuredContent = yield* spec.structured(presented);
  const text = yield* spec.summary(presented);
  const meta = yield* metaOf(spec, presented);

  return McpSchema.CallToolResult.make({
    _meta: Option.getOrUndefined(meta),
    content: [
      McpSchema.TextContent.make({
        text,
      }),
      ...spec.blocks(presented),
    ],
    structuredContent,
  });
});

/**
 * Answers one call: undecodable input is an invalid-params error, and a failed call an error result.
 */
const handleWith = <Input, Value, Presented>(spec: ContentSpec<Input, Value, Presented>) => {
  const decode = Schema.decodeUnknownEffect(spec.view.input);

  return Effect.fnUntraced(function* (payload: Schema.Json) {
    const input = yield* Effect.mapError(decode(payload, CLOSED), (error) => {
      return McpSchema.InvalidParams.make({
        message: `Invalid parameters for tool '${spec.tool.name}': ${error.message}`,
      });
    });

    return yield* Effect.match(completeResult(spec, input), {
      onFailure: spec.failure,
      onSuccess: Function.identity,
    });
  });
};

/**
 * A tool whose results carry more than JSON, with the layer that registers it through the server's tool API.
 */
export const contentTool = <Input, Value, Presented, Name extends string>(spec: ContentSpec<Input, Value, Presented, Name>): RegisteredContentTool<Name> => {
  const layer = Layer.effectDiscard(
    Effect.gen(function* () {
      const mcpServer = yield* McpServer.McpServer;
      const tool = yield* describeTool(spec.tool);

      yield* mcpServer.addTool({
        annotations: spec.tool.annotations,
        handle: handleWith(spec),
        tool,
      });
    }),
  );

  return {
    layer,
    name: spec.tool.name,
  };
};
