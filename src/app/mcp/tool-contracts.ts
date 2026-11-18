import { Schema } from 'effect';

import { TOOL_NAMES, toolMetadata, type ToolName } from '@/app/mcp/tool-metadata';
import { RESOLUTIONS } from '@/features/drafts/model/resolution';
import { MAX_BULK_COUNT } from '@/features/generations/model/bulk-generation';
import { MAX_POLL_WAIT_SECONDS } from '@/features/generations/model/polling-policy';
import { LayoutRowSchema, UnknownRecord } from '@/shared/model/schemas';

export type { ToolName } from '@/app/mcp/tool-metadata';

/**
 * Fields the published attachment schema marks as required, although decoding keeps `file`
 * optional so the adapter can report a precise diagnostic.
 */
const ATTACH_IMAGE_REQUIRED_FIELDS = ['draft_id', 'role', 'file'];

/**
 * Input fields that address one generation.
 */
const REF_FIELDS = { draft_id: Schema.String, request_id: Schema.String };

/**
 * Shorthand for an optional struct key, which keeps the schema table below readable.
 */
const optional = Schema.optionalKey;

/**
 * An integer schema limited to an inclusive range.
 */
const boundedInteger = (minimum: number, maximum: number) => {
  return Schema.Int.check(Schema.isBetween({ maximum, minimum }));
};

/**
 * The native file reference the ChatGPT host passes for an uploaded image.
 */
export const NativeFileSchema = Schema.Struct({
  download_url: Schema.String,
  file_id: Schema.String,
  file_name: optional(Schema.String),
  mime_type: optional(Schema.String),
});

/**
 * One outfit entry of a draft update.
 */
const OutfitSchema = Schema.Struct({ description: Schema.String, title: Schema.String });

/**
 * Input schema of every public tool, used both to decode calls and to publish JSON Schemas.
 */
export const toolSchemas = {
  // The adapter validates native binding and returns its precise attachment diagnostic.
  compose_attach_image: Schema.Struct({
    draft_id: Schema.String,
    file: optional(Schema.Unknown),
    purpose: optional(Schema.String),
    reference_key: optional(Schema.String),
    role: Schema.Literals(['scene', 'person', 'reference']),
  }),
  compose_bulk_status: Schema.Struct(REF_FIELDS),
  compose_create: Schema.Struct({}),
  compose_delete_bulk: Schema.Struct(REF_FIELDS),
  compose_delete_generation: Schema.Struct(REF_FIELDS),
  compose_edit: Schema.Struct(
    // oxlint-disable-next-line eslint/sort-keys -- field order defines the published JSON Schema `required` order
    { draft_id: Schema.String, instruction: Schema.String, source_request_id: Schema.String },
  ),
  compose_generate: Schema.Struct(REF_FIELDS),
  compose_generate_bulk: Schema.Struct({
    ...REF_FIELDS,
    count: boundedInteger(1, MAX_BULK_COUNT),
  }),
  compose_generations: Schema.Struct({ cursor: optional(Schema.String) }),
  compose_history: Schema.Struct({
    cursor: optional(Schema.String),
    draft_id: Schema.String,
  }),
  compose_open: Schema.Struct({ draft_id: optional(Schema.String) }),
  compose_poll: Schema.Struct({
    ...REF_FIELDS,
    wait_seconds: optional(boundedInteger(0, MAX_POLL_WAIT_SECONDS)),
  }),
  compose_poll_bulk: Schema.Struct({
    ...REF_FIELDS,
    poll_cursor: optional(boundedInteger(0, MAX_BULK_COUNT - 1)),
  }),
  compose_read: Schema.Struct({ draft_id: Schema.String }),
  compose_remove_reference: Schema.Struct({
    draft_id: Schema.String,
    reference_key: Schema.String,
  }),
  compose_result: Schema.Struct(REF_FIELDS),
  compose_result_chunk: Schema.Struct({ ...REF_FIELDS, offset: Schema.Natural }),
  compose_status: Schema.Struct({}),
  compose_update: Schema.Struct({
    boxes: optional(Schema.mutable(Schema.Array(LayoutRowSchema))),
    choices: optional(UnknownRecord),
    draft_id: Schema.String,
    outfits: optional(Schema.mutable(Schema.Array(OutfitSchema))),
    prompt: optional(Schema.String),
    resolution: optional(Schema.Literals(RESOLUTIONS)),
  }),
} satisfies Record<ToolName, Schema.Constraint>;

/**
 * The JSON Schema emitted for a tool's input struct; an empty struct yields `{ not: { type: 'null' } }` instead of an object schema.
 */
const ToolInputSchemaShape = Schema.Struct({
  additionalProperties: optional(Schema.Boolean),
  not: optional(Schema.Unknown),
  properties: optional(UnknownRecord),
  required: optional(Schema.Array(Schema.String)),
  type: optional(Schema.String),
});

/**
 * Narrows a generated JSON Schema to the input schema shape.
 */
const isToolInputSchema = Schema.is(ToolInputSchemaShape);

/**
 * Published for a tool whose generated schema has no object shape.
 */
const EMPTY_INPUT_SCHEMA: typeof ToolInputSchemaShape.Type = {};

/**
 * Forbids undeclared properties on every object schema, recursively.
 */
const closeObjects = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(closeObjects);
  }

  if (typeof value !== 'object' || value === null) {
    return value;
  }

  const output: Record<string, unknown> = Object.fromEntries(
    Object.entries(value).map(([key, child]) => {
      return [key, closeObjects(child)];
    }),
  );

  if (output.type !== 'object' || typeof output.properties !== 'object' || output.properties === null) {
    return output;
  }

  return { ...output, additionalProperties: false };
};

/**
 * The closed JSON input schema of a tool; the attachment tool also documents the native file shape.
 */
const toolInputSchema = (name: ToolName) => {
  const closed = closeObjects(Schema.toJsonSchemaDocument(toolSchemas[name]).schema);

  if (!isToolInputSchema(closed)) {
    return EMPTY_INPUT_SCHEMA;
  }

  if (name !== 'compose_attach_image') {
    return closed;
  }

  return {
    ...closed,
    properties: { ...closed.properties, file: closeObjects(Schema.toJsonSchemaDocument(NativeFileSchema).schema) },
    required: ATTACH_IMAGE_REQUIRED_FIELDS,
  };
};

/**
 * The `tools/list` entry of one tool.
 */
const describeTool = (name: ToolName) => {
  return { name, ...toolMetadata[name], inputSchema: toolInputSchema(name) };
};

/**
 * Lists every public tool with its host metadata and closed JSON input schema.
 */
export const toolList = () => {
  return TOOL_NAMES.map(describeTool);
};
