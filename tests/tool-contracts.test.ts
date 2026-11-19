import { describe, it } from '@effect/vitest';
import { Array, Effect, Predicate } from 'effect';
import { expect } from 'vite-plus/test';

import { publishedTools, toolContract } from './helpers/tool-contracts.ts';

/**
 * Published contract of the native file attachment tool.
 */
const attachment = toolContract('compose_attach_image');

describe('Public tool contracts', () => {
  it.effect('declares the attachment parameter as a native ChatGPT file', () => {
    return Effect.gen(function* () {
      expect((yield* attachment)._meta['openai/fileParams']).toStrictEqual(['file']);
    });
  });

  it.effect('requires a draft, role and file for attachment', () => {
    return Effect.gen(function* () {
      expect((yield* attachment).inputSchema.required).toStrictEqual(['draft_id', 'role', 'file']);
    });
  });

  it.effect('declares the complete host file schema with optional name and MIME', () => {
    return Effect.gen(function* () {
      expect((yield* attachment).inputSchema.properties.file).toStrictEqual({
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
      expect((yield* attachment).annotations.readOnlyHint).toBe(false);
    });
  });

  it.effect('omits the retired base64 upload tool', () => {
    return Effect.gen(function* () {
      const contract = yield* toolContract('compose_upload');
      expect(contract).toBeUndefined();
    });
  });

  it.effect('exposes tools without custom UI bindings', () => {
    return Effect.gen(function* () {
      const tools = yield* publishedTools;

      expect(
        Array.filter(tools, (tool) => {
          return Predicate.hasProperty(tool._meta, 'ui');
        }),
      ).toStrictEqual([]);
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
