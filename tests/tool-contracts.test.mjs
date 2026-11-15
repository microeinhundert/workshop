import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { toolList } from '../worker/adapters/inbound/tool-contracts.js';

const attachment = () =>
  toolList().find((tool) => tool.name === 'compose_attach_image');

describe('Public tool contracts', () => {
  it('declares the attachment parameter as a native ChatGPT file', () => {
    assert.deepEqual(attachment()._meta['openai/fileParams'], ['file']);
  });

  it('requires a draft, role and file for attachment', () => {
    assert.deepEqual(attachment().inputSchema.required, ['draft_id', 'role', 'file']);
  });

  it('declares the complete host file schema with optional name and MIME', () => {
    assert.deepEqual(attachment().inputSchema.properties.file, {
      type: 'object',
      properties: {
        download_url: { type: 'string' },
        file_id: { type: 'string' },
        mime_type: { type: 'string' },
        file_name: { type: 'string' },
      },
      required: ['download_url', 'file_id'],
      additionalProperties: false,
    });
  });

  it('marks attachment as a write operation', () => {
    assert.equal(attachment().annotations.readOnlyHint, false);
  });

  it('omits the retired base64 upload tool', () => {
    assert.ok(!toolList().some((tool) => tool.name === 'compose_upload'));
  });

  it('exposes tools without custom UI bindings', () => {
    assert.ok(toolList().every((tool) => !tool._meta?.ui));
  });
});
