import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Predicate, Record, Schema, String } from 'effect';

import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';
import { publishedTools, toolContract } from '#tests/helpers/tool-contracts.ts';
import { TOOL_NAMES, type ToolName } from '#tests/helpers/tool-success.ts';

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
const encodeJsonText = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * Published contract of the named tool; a tool the Studio does not publish fails the test.
 */
const contractOf = (name: ToolName) => {
  return Effect.flatMap(toolContract(name), Effect.fromOption);
};

describe('Public tool contracts', () => {
  it.effect('takes a completed version, its instruction and nothing else on the connected edit contract', () => {
    return Effect.gen(function* () {
      const edit = yield* contractOf('compose_edit');
      const { properties } = yield* decodeOptionalProperties(edit.inputSchema);

      assert.deepStrictEqual(Array.sort(Record.keys(properties), String.Order), ['draftId', 'instruction', 'requestId']);
    });
  });

  it.effect('keeps the attachment tool out of the model’s tool list so only the widget calls it', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image');

      assert.deepStrictEqual(attachment._meta?.ui, {
        resourceUri: 'ui://studio/widget-v6.html',
        visibility: ['app'],
      });
    });
  });

  it.effect('keeps the widget failure tool out of the model’s tool list so only the widget calls it', () => {
    return Effect.gen(function* () {
      const report = yield* contractOf('compose_report_widget_failure');

      assert.deepStrictEqual(report._meta?.ui, {
        resourceUri: 'ui://studio/widget-v6.html',
        visibility: ['app'],
      });
    });
  });

  it.effect('declares no ChatGPT file parameter on the attachment tool', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image');

      assert.isUndefined(attachment._meta?.['openai/fileParams']);
    });
  });

  it.effect('requires a draft, role and file for attachment', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image');

      assert.deepStrictEqual(attachment.inputSchema.required, ['draftId', 'role', 'file']);
    });
  });

  it.effect('declares the uploaded file as its download URL and file ID', () => {
    return Effect.gen(function* () {
      const attachment = yield* contractOf('compose_attach_image');

      assert.deepStrictEqual(attachment.inputSchema.properties?.file, {
        additionalProperties: false,
        properties: {
          downloadUrl: {
            type: 'string',
          },
          fileId: {
            minLength: 1,
            type: 'string',
          },
        },
        required: ['downloadUrl', 'fileId'],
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

  it.effect('requires a draft, key and purpose to request a reference photo', () => {
    return Effect.gen(function* () {
      const request = yield* contractOf('compose_request_reference');

      assert.deepStrictEqual(request.inputSchema.required, ['draftId', 'referenceKey', 'purpose']);
    });
  });

  it.effect('publishes exactly the Studio tools', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      const names = Array.map(tools, (tool) => {
        return tool.name;
      });

      assert.deepStrictEqual(Array.sort(names, String.Order), TOOL_NAMES);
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
