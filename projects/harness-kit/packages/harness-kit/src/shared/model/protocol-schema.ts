// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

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
 * A JSON Schema (draft 2020-12) standing alone: its dialect and its definitions inline.
 */
export type StandaloneJsonSchema = JsonSchema.JsonSchema & {
  readonly $defs: JsonSchema.Definitions;
  readonly $schema: string;
};

/**
 * The JSON Schema (draft 2020-12) of the given message, standing alone: its dialect and its definitions inline.
 */
export const standaloneSchema = (message: Schema.Top): StandaloneJsonSchema => {
  const document = Schema.toJsonSchemaDocument(message);

  return {
    $defs: document.definitions,
    $schema: JsonSchema.META_SCHEMA_URI_DRAFT_2020_12,
    ...document.schema,
  };
};

/**
 * The operations of each contract of the protocol, by the contract's name (`tracker`, `forge` …): the same operation
 * name may carry other messages in another contract, such as a tracker's `capabilities` with its key pattern.
 */
export type ProtocolContracts = { readonly [Contract in string]: readonly OperationMessages[] };

/**
 * The JSON Schemas of the executable protocol, generated from its Effect Schemas: the protocol version, the refusal
 * every operation may answer with (exit 1) and the request and response of each operation, by contract and operation
 * name (`contracts.tracker.capabilities`).
 */
export const protocolSchemas = (contracts: ProtocolContracts) => {
  return {
    contracts: Record.map(contracts, (operations) => {
      return Record.fromEntries(
        Array.map(operations, (operation) => {
          return [
            operation.name,
            {
              request: standaloneSchema(operation.request),
              response: standaloneSchema(operation.response),
            },
          ];
        }),
      );
    }),
    protocol: PROTOCOL_VERSION,
    refusal: standaloneSchema(RefusalResponseSchema),
  };
};

/**
 * Writes a JSON value as text indented by two spaces: the JSON Schemas of the protocol as `harness-kit protocol schema`
 * prints them, and the reference the docs site is generated from.
 */
export const encodeIndentedJson = Schema.encodeEffect(
  Schema.fromJsonString(Schema.Unknown, {
    space: 2,
  }),
);
