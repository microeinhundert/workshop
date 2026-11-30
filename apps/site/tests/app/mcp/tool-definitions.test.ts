import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Predicate, Record, Schema, String } from 'effect';

import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';
import { publishedTools, toolContract } from '#tests/helpers/tool-contracts.ts';
import type { ToolName } from '#tests/helpers/tool-success.ts';

/**
 * Decodes the published JSON schema of a property that only accepts listed strings.
 */
const decodeEnumProperty = Schema.decodeUnknownEffect(
  Schema.Struct({
    enum: Schema.Array(Schema.String),
  }),
);

/**
 * Decodes the published JSON schema of an array property down to its item schema.
 */
const decodeArrayItems = Schema.decodeUnknownEffect(
  Schema.Struct({
    items: Schema.Unknown,
  }),
);

/**
 * Decodes the published JSON schema of an object down to its properties and required keys.
 */
const decodeObjectProperties = Schema.decodeUnknownEffect(
  Schema.Struct({
    properties: Schema.Record(Schema.String, Schema.Unknown),
    required: Schema.Array(Schema.String),
  }),
);

/**
 * Decodes the published JSON schema of an object whose properties are all optional down to its properties.
 */
const decodeOptionalProperties = Schema.decodeUnknownEffect(
  Schema.Struct({
    properties: Schema.Record(Schema.String, Schema.Unknown),
  }),
);

/**
 * Encodes a published JSON schema as its JSON text.
 */
const encodeJsonText = Schema.encodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * Names of the tools the Studio publishes, in alphabetical order.
 */
const STUDIO_TOOLS = [
  'compose_attach_image',
  'compose_attach_image_url',
  'compose_attach_snapshot',
  'compose_create',
  'compose_delete_generation',
  'compose_delete_group',
  'compose_draft_state',
  'compose_edit',
  'compose_generate',
  'compose_generate_group',
  'compose_generations',
  'compose_group_status',
  'compose_history',
  'compose_inspect_image',
  'compose_open',
  'compose_poll',
  'compose_poll_group',
  'compose_read',
  'compose_remove_reference',
  'compose_repeat',
  'compose_result',
  'compose_result_chunk',
  'compose_stage_catalog',
  'compose_status',
  'compose_update',
  'snapshot_inspect',
  'snapshot_saved',
  'snapshot_search',
];

/**
 * Published contract of the named tool; a tool the Studio does not publish fails the test.
 */
const contractOf = (name: ToolName) => {
  return Effect.flatMap(toolContract(name), Effect.fromOption);
};

describe('Public tool contracts', () => {
  it.effect('exposes correction and user-edit purposes on the connected edit contract', () => {
    return Effect.gen(function* () {
      const edit = yield* contractOf('compose_edit');
      const purpose = yield* decodeEnumProperty(edit.inputSchema.properties?.purpose);

      assert.deepStrictEqual(purpose.enum, ['correction', 'user_edit']);
    });
  });

  it.effect('declares the attachment parameter as a native ChatGPT file', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image');

      assert.deepStrictEqual(attachment._meta?.['openai/fileParams'], ['file']);
    });
  });

  it.effect('requires a draft, role and file for attachment', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image');

      assert.deepStrictEqual(attachment.inputSchema.required, ['draftId', 'role', 'file']);
    });
  });

  it.effect('declares the complete host file schema with optional name and MIME', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image');

      assert.deepStrictEqual(attachment.inputSchema.properties?.file, {
        additionalProperties: false,
        properties: {
          download_url: {
            type: 'string',
          },
          file_id: {
            type: 'string',
          },
          file_name: {
            type: 'string',
          },
          mime_type: {
            type: 'string',
          },
        },
        required: ['download_url', 'file_id'],
        type: 'object',
      });
    });
  });

  it.effect('requires a draft, role and image URL for a web image attachment', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image_url');

      assert.deepStrictEqual(attachment.inputSchema.required, ['draftId', 'role', 'imageUrl']);
    });
  });

  it.effect('marks a web image attachment as reaching the open world', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image_url');

      assert.isTrue(attachment.annotations?.openWorldHint);
    });
  });

  it.effect('marks attachment as a write operation', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image');

      assert.isFalse(attachment.annotations?.readOnlyHint);
    });
  });

  it.effect('marks generation deletion as destructive', () => {
    return Effect.gen(function* () {
      const deletion = yield* contractOf('compose_delete_generation');

      assert.isTrue(deletion.annotations?.destructiveHint);
    });
  });

  it.effect('exposes the supported resolution classes on the update tool', () => {
    return Effect.gen(function* () {
      const update = yield* contractOf('compose_update');

      const resolution = yield* decodeEnumProperty(update.inputSchema.properties?.resolution);

      assert.deepStrictEqual(resolution.enum, ResolutionSchema.literals);
    });
  });

  it.effect('keeps resolution optional on the update tool', () => {
    return Effect.gen(function* () {
      const update = yield* contractOf('compose_update');

      assert.notInclude(update.inputSchema.required ?? [], 'resolution');
    });
  });

  it.effect('publishes the optional face box of a layout row on the update tool', () => {
    return Effect.gen(function* () {
      const update = yield* contractOf('compose_update');

      const rows = yield* decodeArrayItems(update.inputSchema.properties?.boxes);
      const row = yield* decodeObjectProperties(rows.items);

      assert.property(row.properties, 'faceBbox');
      assert.notInclude(row.required, 'faceBbox');
    });
  });

  it.effect('publishes an answer for every choice stage on the update tool', () => {
    return Effect.gen(function* () {
      const update = yield* contractOf('compose_update');

      const answers = yield* decodeOptionalProperties(update.inputSchema.properties?.answers);

      assert.deepStrictEqual(Array.sort(Record.keys(answers.properties), String.Order), [
        'accessories',
        'clothing',
        'expression',
        'framing',
        'gaze',
        'generationMode',
        'groupCount',
        'hairDrape',
        'hairstyle',
        'lighting',
        'operation',
        'placement',
        'pose',
        'target',
      ]);
    });
  });

  it.effect('marks the stage catalog as read-only', () => {
    return Effect.gen(function* () {
      const catalog = yield* contractOf('compose_stage_catalog');

      assert.isTrue(catalog.annotations?.readOnlyHint);
    });
  });

  it.effect('requires a draft and key to remove an optional reference', () => {
    return Effect.gen(function* () {
      const removal = yield* contractOf('compose_remove_reference');

      assert.deepStrictEqual(removal.inputSchema.required, ['draftId', 'referenceKey']);
    });
  });

  it.effect('publishes exactly the Studio tools', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      const names = Array.map(tools, (tool) => {
        return tool.name;
      });

      assert.deepStrictEqual(Array.sort(names, String.Order), STUDIO_TOOLS);
    });
  });

  it.effect('requires the generation and the new request ID to repeat a generation', () => {
    return Effect.gen(function* () {
      const repeat = yield* contractOf('compose_repeat');

      assert.deepStrictEqual(repeat.inputSchema.required, ['draftId', 'requestId', 'repeatRequestId']);
    });
  });

  it.effect('marks a repeat as paid work for the external image provider', () => {
    return Effect.gen(function* () {
      const repeat = yield* contractOf('compose_repeat');

      assert.isTrue(repeat.annotations?.openWorldHint);
      assert.isFalse(repeat.annotations?.readOnlyHint);
    });
  });

  it.effect('lists how each member joined its group on the group tools', () => {
    return Effect.gen(function* () {
      const status = yield* contractOf('compose_group_status');

      const output = yield* encodeJsonText(status.outputSchema);

      assert.include(output, '"origin"');
      assert.include(output, '"repeatOf"');
    });
  });

  it.effect('publishes a closed object input schema for every tool', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      const inputContracts = Array.map(tools, (tool) => {
        return [tool.inputSchema.type, tool.inputSchema.additionalProperties];
      });

      assert.deepStrictEqual(
        inputContracts,
        Array.map(tools, () => {
          return ['object', false];
        }),
      );
    });
  });

  it.effect('advertises no favorite time on the generate tool, which never sends one', () => {
    return Effect.gen(function* () {
      const generate = yield* contractOf('compose_generate');

      const output = yield* encodeJsonText(generate.outputSchema);

      assert.notInclude(output, 'favoritedAt');
    });
  });

  it.effect('publishes the structured output schema of every tool', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      const withoutOutput = Array.filter(tools, (tool) => {
        return Predicate.isUndefined(tool.outputSchema);
      });

      assert.deepStrictEqual(withoutOutput, []);
    });
  });
});
