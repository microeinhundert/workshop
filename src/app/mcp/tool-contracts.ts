import { Schema } from 'effect';

import { toolMetadata, type ToolName } from '@/app/mcp/tool-metadata';
import { RESOLUTIONS } from '@/features/drafts/model/resolution';
import { MAX_BULK_COUNT } from '@/features/generations/model/bulk-generation';
import { MAX_POLL_WAIT_SECONDS } from '@/features/generations/model/polling-policy';
import { LayoutRowSchema, UnknownRecord } from '@/shared/model/schemas';

export type { ToolName } from '@/app/mcp/tool-metadata';

const optional = Schema.optionalKey;

const ref = { draft_id: Schema.String, request_id: Schema.String };

const boundedInteger = (minimum: number, maximum: number) => {
  return Schema.Int.check(Schema.isBetween({ minimum, maximum }));
};

export const NativeFileSchema = Schema.Struct({
  download_url: Schema.String,
  file_id: Schema.String,
  file_name: optional(Schema.String),
  mime_type: optional(Schema.String),
});

export const toolSchemas = {
  // The adapter validates native binding and returns its precise attachment diagnostic.
  compose_attach_image: Schema.Struct({
    draft_id: Schema.String,
    role: Schema.Literals(['scene', 'person', 'reference']),
    file: optional(Schema.Unknown),
    reference_key: optional(Schema.String),
    purpose: optional(Schema.String),
  }),
  compose_bulk_status: Schema.Struct(ref),
  compose_create: Schema.Struct({}),
  compose_delete_bulk: Schema.Struct(ref),
  compose_delete_generation: Schema.Struct(ref),
  compose_edit: Schema.Struct({
    draft_id: Schema.String,
    source_request_id: Schema.String,
    instruction: Schema.String,
  }),
  compose_generate: Schema.Struct(ref),
  compose_generate_bulk: Schema.Struct({
    ...ref,
    count: boundedInteger(1, MAX_BULK_COUNT),
  }),
  compose_generations: Schema.Struct({ cursor: optional(Schema.String) }),
  compose_history: Schema.Struct({
    draft_id: Schema.String,
    cursor: optional(Schema.String),
  }),
  compose_open: Schema.Struct({ draft_id: optional(Schema.String) }),
  compose_poll: Schema.Struct({
    ...ref,
    wait_seconds: optional(boundedInteger(0, MAX_POLL_WAIT_SECONDS)),
  }),
  compose_poll_bulk: Schema.Struct({
    ...ref,
    poll_cursor: optional(boundedInteger(0, MAX_BULK_COUNT - 1)),
  }),
  compose_read: Schema.Struct({ draft_id: Schema.String }),
  compose_remove_reference: Schema.Struct({
    draft_id: Schema.String,
    reference_key: Schema.String,
  }),
  compose_result: Schema.Struct(ref),
  compose_result_chunk: Schema.Struct({ ...ref, offset: Schema.Natural }),
  compose_status: Schema.Struct({}),
  compose_update: Schema.Struct({
    draft_id: Schema.String,
    prompt: optional(Schema.String),
    resolution: optional(Schema.Literals(RESOLUTIONS)),
    boxes: optional(Schema.mutable(Schema.Array(LayoutRowSchema))),
    choices: optional(UnknownRecord),
    outfits: optional(Schema.mutable(Schema.Array(Schema.Struct({ title: Schema.String, description: Schema.String })))),
  }),
} satisfies Record<ToolName, Schema.Constraint>;

function closeObjects(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(closeObjects);
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  const output: Record<string, unknown> = Object.fromEntries(
    Object.entries(value).map(([key, child]) => {
      return [key, closeObjects(child)];
    }),
  );
  if (output.type === 'object' && output.properties) {
    output.additionalProperties = false;
  }
  return output;
}

export function toolList() {
  return (Object.keys(toolSchemas) as ToolName[]).map((name) => {
    const doc = Schema.toJsonSchemaDocument(toolSchemas[name]);
    const inputSchema = closeObjects(doc.schema) as {
      additionalProperties: boolean;
      properties: Record<string, unknown>;
      required?: string[];
      type: string;
    };
    if (name === 'compose_attach_image') {
      inputSchema.properties.file = closeObjects(Schema.toJsonSchemaDocument(NativeFileSchema).schema);
      inputSchema.required = ['draft_id', 'role', 'file'];
    }
    return { name, ...toolMetadata[name], inputSchema };
  });
}
