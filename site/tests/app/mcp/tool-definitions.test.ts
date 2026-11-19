import { describe, it } from '@effect/vitest';
import { Array, Effect, Schema, String } from 'effect';
import { expect } from 'vite-plus/test';

import { publishedTools, toolContract } from '#tests/helpers/tool-contracts.ts';
import { RESOLUTIONS } from '@/features/drafts/model/composition-settings';

/**
 * Published contract of the native file attachment tool.
 */
const attachment = Effect.flatMap(toolContract('compose_attach_image'), Effect.fromOption);

/**
 * Decodes the published JSON schema of a property that only accepts listed strings.
 */
const decodeEnumProperty = Schema.decodeUnknownEffect(Schema.Struct({ enum: Schema.Array(Schema.String) }));

/**
 * Names of the tools the Studio publishes, in alphabetical order.
 */
const STUDIO_TOOLS = [
  'compose_attach_image',
  'compose_bulk_status',
  'compose_create',
  'compose_delete_bulk',
  'compose_delete_generation',
  'compose_edit',
  'compose_generate',
  'compose_generate_bulk',
  'compose_generations',
  'compose_history',
  'compose_open',
  'compose_poll',
  'compose_poll_bulk',
  'compose_read',
  'compose_remove_reference',
  'compose_result',
  'compose_result_chunk',
  'compose_status',
  'compose_update',
];

describe('Public tool contracts', () => {
  it.effect('declares the attachment parameter as a native ChatGPT file', () => {
    return Effect.gen(function* () {
      expect((yield* attachment)._meta?.['openai/fileParams']).toStrictEqual(['file']);
    });
  });

  it.effect('requires a draft, role and file for attachment', () => {
    return Effect.gen(function* () {
      expect((yield* attachment).inputSchema.required).toStrictEqual(['draft_id', 'role', 'file']);
    });
  });

  it.effect('declares the complete host file schema with optional name and MIME', () => {
    return Effect.gen(function* () {
      expect((yield* attachment).inputSchema.properties?.file).toStrictEqual({
        additionalProperties: false,
        properties: {
          download_url: { type: 'string' },
          file_id: { type: 'string' },
          file_name: { type: 'string' },
          mime_type: { type: 'string' },
        },
        required: ['download_url', 'file_id'],
        type: 'object',
      });
    });
  });

  it.effect('marks attachment as a write operation', () => {
    return Effect.gen(function* () {
      expect((yield* attachment).annotations?.readOnlyHint).toBe(false);
    });
  });

  it.effect('marks generation deletion as destructive', () => {
    return Effect.gen(function* () {
      const deletion = yield* Effect.flatMap(toolContract('compose_delete_generation'), Effect.fromOption);
      expect(deletion.annotations?.destructiveHint).toBe(true);
    });
  });

  it.effect('exposes the supported resolution classes on the update tool', () => {
    return Effect.gen(function* () {
      const update = yield* Effect.flatMap(toolContract('compose_update'), Effect.fromOption);
      const resolution = yield* decodeEnumProperty(update.inputSchema.properties?.resolution);
      expect(resolution.enum).toStrictEqual(RESOLUTIONS);
    });
  });

  it.effect('keeps resolution optional on the update tool', () => {
    return Effect.gen(function* () {
      const update = yield* Effect.flatMap(toolContract('compose_update'), Effect.fromOption);
      expect(update.inputSchema.required).not.toContain('resolution');
    });
  });

  it.effect('requires a draft and key to remove an optional reference', () => {
    return Effect.gen(function* () {
      const removal = yield* Effect.flatMap(toolContract('compose_remove_reference'), Effect.fromOption);
      expect(removal.inputSchema.required).toStrictEqual(['draft_id', 'reference_key']);
    });
  });

  it.effect('publishes exactly the Studio tools', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      const names = Array.map(tools, (tool) => {
        return tool.name;
      });

      expect(Array.sort(names, String.Order)).toStrictEqual(STUDIO_TOOLS);
    });
  });

  it.effect('publishes a closed object input schema for every tool', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      expect(
        Array.map(tools, (tool) => {
          return [tool.inputSchema.type, tool.inputSchema.additionalProperties];
        }),
      ).toStrictEqual(
        Array.map(tools, () => {
          return ['object', false];
        }),
      );
    });
  });

  it.effect('publishes the structured output schema of every tool', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      expect(
        Array.filter(tools, (tool) => {
          return tool.outputSchema === undefined;
        }),
      ).toStrictEqual([]);
    });
  });
});
