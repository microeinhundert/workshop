import { Schema } from 'effect';
import { toolMetadata, type ToolName } from './tool-metadata.ts';
import { LayoutRowSchema, UnknownRecord } from '../../domain/schemas.ts';
import { RESOLUTIONS } from '../../domain/generation-settings.ts';
import { MAX_BULK_COUNT } from '../../domain/bulk-generation.ts';
import { MAX_POLL_WAIT_SECONDS } from '../../application/polling-policy.ts';
export type { ToolName } from './tool-metadata.ts';
const optional = Schema.optionalKey;
const ref = { draft_id: Schema.String, request_id: Schema.String };
export const NativeFileSchema = Schema.Struct({
  download_url: Schema.String,
  file_id: Schema.String,
  mime_type: optional(Schema.String),
  file_name: optional(Schema.String),
});
export const toolSchemas = {
  compose_open: Schema.Struct({ draft_id: optional(Schema.String) }),
  compose_status: Schema.Struct({}),
  compose_create: Schema.Struct({}),
  compose_generations: Schema.Struct({ cursor: optional(Schema.String) }),
  compose_delete_generation: Schema.Struct(ref),
  compose_read: Schema.Struct({ draft_id: Schema.String }),
  // The adapter validates native binding and returns its precise attachment diagnostic.
  compose_attach_image: Schema.Struct({
    draft_id: Schema.String,
    role: Schema.Literals(['scene', 'person', 'reference']),
    file: optional(Schema.Unknown),
    reference_key: optional(Schema.String),
    purpose: optional(Schema.String),
  }),
  compose_remove_reference: Schema.Struct({
    draft_id: Schema.String,
    reference_key: Schema.String,
  }),
  compose_update: Schema.Struct({
    draft_id: Schema.String,
    prompt: optional(Schema.String),
    resolution: optional(Schema.Literals(RESOLUTIONS)),
    boxes: optional(Schema.mutable(Schema.Array(LayoutRowSchema))),
    choices: optional(UnknownRecord),
    outfits: optional(
      Schema.mutable(
        Schema.Array(
          Schema.Struct({ title: Schema.String, description: Schema.String }),
        ),
      ),
    ),
  }),
  compose_history: Schema.Struct({
    draft_id: Schema.String,
    cursor: optional(Schema.String),
  }),
  compose_edit: Schema.Struct({
    draft_id: Schema.String,
    source_request_id: Schema.String,
    instruction: Schema.String,
  }),
  compose_generate: Schema.Struct(ref),
  compose_result: Schema.Struct(ref),
  compose_result_chunk: Schema.Struct({ ...ref, offset: Schema.Number }),
  compose_poll: Schema.Struct({ ...ref, wait_seconds: optional(Schema.Number) }),
  compose_generate_bulk: Schema.Struct({ ...ref, count: Schema.Number }),
  compose_bulk_status: Schema.Struct(ref),
  compose_delete_bulk: Schema.Struct(ref),
  compose_poll_bulk: Schema.Struct({ ...ref, poll_cursor: optional(Schema.Number) }),
} satisfies Record<ToolName, Schema.Constraint>;
function closeObjects(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(closeObjects);
  if (!value || typeof value !== 'object') return value;
  const output: Record<string, unknown> = Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, closeObjects(child)]),
  );
  if (output.type === 'object' && output.properties)
    output.additionalProperties = false;
  return output;
}
export function toolList() {
  return (Object.keys(toolSchemas) as ToolName[]).map((name) => {
    const doc = Schema.toJsonSchemaDocument(toolSchemas[name]);
    const inputSchema = closeObjects(doc.schema) as {
      type: string;
      properties: Record<string, unknown>;
      required?: string[];
      additionalProperties: boolean;
    };
    if (name === 'compose_attach_image') {
      inputSchema.properties.file = closeObjects(
        Schema.toJsonSchemaDocument(NativeFileSchema).schema,
      );
      inputSchema.required = ['draft_id', 'role', 'file'];
    }
    if (name === 'compose_generate_bulk')
      inputSchema.properties.count = {
        type: 'integer',
        minimum: 1,
        maximum: MAX_BULK_COUNT,
      };
    if (name === 'compose_poll_bulk')
      inputSchema.properties.poll_cursor = {
        type: 'integer',
        minimum: 0,
        maximum: MAX_BULK_COUNT - 1,
      };
    if (name === 'compose_poll')
      inputSchema.properties.wait_seconds = {
        type: 'integer',
        minimum: 0,
        maximum: MAX_POLL_WAIT_SECONDS,
      };
    if (name === 'compose_result_chunk')
      inputSchema.properties.offset = { type: 'integer', minimum: 0 };
    return { name, ...toolMetadata[name], inputSchema };
  });
}
