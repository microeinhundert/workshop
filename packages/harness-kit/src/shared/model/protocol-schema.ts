import { Array, JsonSchema, Record, Schema } from 'effect';

import { type OperationName, PROTOCOL_VERSION, RefusalResponseSchema } from '#src/shared/model/protocol-message.ts';

/**
 * The messages of one operation, as its JSON Schemas are generated from them.
 */
export interface OperationMessages {
  readonly name: OperationName;
  readonly request: Schema.Top;
  readonly response: Schema.Top;
}

/**
 * The JSON Schema (draft 2020-12) of the given message, standing alone: its dialect and its definitions inline.
 */
const standaloneSchema = (message: Schema.Top) => {
  const document = Schema.toJsonSchemaDocument(message);

  return {
    $defs: document.definitions,
    $schema: JsonSchema.META_SCHEMA_URI_DRAFT_2020_12,
    ...document.schema,
  };
};

/**
 * The JSON Schemas of the executable protocol, generated from its Effect Schemas: the protocol version, the refusal
 * every operation may answer with (exit 1) and the request and response of each of the given operations, by name.
 */
export const protocolSchemas = (operations: readonly OperationMessages[]) => {
  return {
    operations: Record.fromEntries(
      Array.map(operations, (operation) => {
        return [
          operation.name,
          {
            request: standaloneSchema(operation.request),
            response: standaloneSchema(operation.response),
          },
        ];
      }),
    ),
    protocol: PROTOCOL_VERSION,
    refusal: standaloneSchema(RefusalResponseSchema),
  };
};

/**
 * Writes the JSON Schemas of the protocol as JSON text indented by two spaces, as `harness-kit protocol schema` prints
 * them.
 */
export const encodeProtocolSchemas = Schema.encodeEffect(
  Schema.fromJsonString(Schema.Unknown, {
    space: 2,
  }),
);
