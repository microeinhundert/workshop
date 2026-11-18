import { describe, expect, it } from 'vite-plus/test';

import { toolList } from '@/app/mcp/tool-contracts';

const attachment = (): any => {
  return toolList().find((tool) => {
    return tool.name === 'compose_attach_image';
  });
};

describe('Public tool contracts', () => {
  it('declares the attachment parameter as a native ChatGPT file', () => {
    expect(attachment()._meta['openai/fileParams']).toStrictEqual(['file']);
  });

  it('requires a draft, role and file for attachment', () => {
    expect(attachment().inputSchema.required).toStrictEqual(['draft_id', 'role', 'file']);
  });

  it('declares the complete host file schema with optional name and MIME', () => {
    expect(attachment().inputSchema.properties.file).toStrictEqual({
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
    expect(attachment().annotations.readOnlyHint).toBe(false);
  });

  it('omits the retired base64 upload tool', () => {
    expect(
      toolList().map((tool) => {
        return tool.name;
      }),
    ).not.toContain('compose_upload');
  });

  it('exposes tools without custom UI bindings', () => {
    expect(
      toolList().filter((tool: any) => {
        return Boolean(tool._meta?.ui);
      }),
    ).toStrictEqual([]);
  });
});
