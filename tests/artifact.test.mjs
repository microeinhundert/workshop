import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFile } from 'node:fs/promises';
import { MemoryBucket } from '../scripts/lib/memory-bucket.mjs';

describe('Deployment artifact', () => {
  it('contains a valid hosting manifest', async () => {
    const manifest = await readFile(
      new URL('../dist/.openai/hosting.json', import.meta.url),
      'utf8',
    );
    assert.doesNotThrow(() => JSON.parse(manifest));
  });

  it('exports a Worker fetch handler as an ES module', async () => {
    const source = await readFile(
      new URL('../dist/server/index.js', import.meta.url),
      'utf8',
    );
    const worker = await import(
      `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
    );
    assert.equal(typeof worker.default?.fetch, 'function');
  });
});

describe('Compiled Studio pages', () => {
  for (const path of ['/connect', '/generations']) {
    it(`renders the Remix page and compiled asset link for ${path}`, async () => {
      const { default: worker } = await import('../worker/index.js');
      const response = await worker.fetch(
        new Request(`https://test.example${path}`, {
          headers: { 'oai-authenticated-user-id': 'alice' },
        }),
        { BUCKET: new MemoryBucket() },
      );
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.match(html, /^<!DOCTYPE html>/i);
      assert.match(html, /<style nonce=/);
      assert.match(html, /src="\/assets\/studio\.js\?v=/);
      assert.doesNotMatch(html, /__PAGE_(?:SCRIPT|STYLES)__/);
    });
  }
});
