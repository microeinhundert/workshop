import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFile } from 'node:fs/promises';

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
