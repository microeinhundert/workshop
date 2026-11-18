import { Array, Predicate } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { toolList } from '@/app/mcp/tool-contracts';

import { toolContract } from './helpers/tool-contracts.ts';

/**
 * Published contract of the native file attachment tool.
 */
const ATTACHMENT = toolContract('compose_attach_image');

describe('Public tool contracts', () => {
  it('declares the attachment parameter as a native ChatGPT file', () => {
    expect(ATTACHMENT._meta['openai/fileParams']).toStrictEqual(['file']);
  });

  it('requires a draft, role and file for attachment', () => {
    expect(ATTACHMENT.inputSchema.required).toStrictEqual(['draft_id', 'role', 'file']);
  });

  it('declares the complete host file schema with optional name and MIME', () => {
    expect(ATTACHMENT.inputSchema.properties.file).toStrictEqual({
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

  it('marks attachment as a write operation', () => {
    expect(ATTACHMENT.annotations.readOnlyHint).toBe(false);
  });

  it('omits the retired base64 upload tool', () => {
    expect(toolContract('compose_upload')).toBeUndefined();
  });

  it('exposes tools without custom UI bindings', () => {
    expect(
      Array.filter(toolList(), (tool: any) => {
        return Predicate.isTruthy(tool._meta?.ui);
      }),
    ).toStrictEqual([]);
  });
});
