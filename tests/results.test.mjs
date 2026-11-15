import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';
import { png } from './helpers/images.mjs';

const largeResult = () => png({ width: 1024, height: 1024, compression: 0 });

describe('Result delivery', () => {
  it('reports the cached result size', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    assert.equal(
      (await f.tool('compose_result', ref)).result.size_bytes,
      f.state.result.length,
    );
  });

  it('keeps image bytes out of polling descriptors', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    assert.ok(!('data' in (await f.tool('compose_poll', ref)).result));
  });

  it('keeps an HTTP polling response small for a multi-megabyte image', async (t) => {
    const f = studio(t, { result: largeResult() });
    const { ref } = await f.completed();
    assert.ok(JSON.stringify(await f.tool('compose_poll', ref)).length < 1000);
  });

  it('keeps an MCP polling response small for a multi-megabyte image', async (t) => {
    const f = studio(t, { result: largeResult() });
    const { ref } = await f.completed();
    assert.ok(JSON.stringify(await f.call('compose_poll', ref)).length < 3000);
  });

  it('does not return inline image blocks while polling', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    assert.ok(
      !(await f.call('compose_poll', ref)).content.some(
        (block) => block.type === 'image',
      ),
    );
  });

  it('provides a resource link for a completed image', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    assert.ok(
      (await f.call('compose_result', ref)).content.some(
        (block) => block.type === 'resource_link',
      ),
    );
  });

  it('keeps a completed-image MCP response bounded', async (t) => {
    const f = studio(t, { result: largeResult() });
    const { ref } = await f.completed();
    assert.ok(JSON.stringify(await f.call('compose_result', ref)).length < 3000);
  });

  it('returns bounded chunks for a large stored result', async (t) => {
    const f = studio(t, { result: largeResult() });
    const { ref } = await f.completed();
    const chunk = await f.call('compose_result_chunk', { ...ref, offset: 0 });
    assert.ok(JSON.stringify(chunk).length < 68000);
  });

  it('keeps encoded chunk data out of the text summary', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const chunk = await f.call('compose_result_chunk', { ...ref, offset: 0 });
    assert.ok(!chunk.content[0].text.includes('"data":'));
  });

  it('reconstructs the stored image from successive chunk offsets', async (t) => {
    const f = studio(t, { result: largeResult() });
    const { ref } = await f.completed();
    const recovered = [];
    let offset = 0;
    while (offset < f.state.result.length) {
      const chunk = await f.call('compose_result_chunk', { ...ref, offset });
      const part = chunk.structuredContent;
      assert.ok(part.next_offset > offset, 'Recovery must advance to the next chunk');
      recovered.push(Buffer.from(part.data, 'base64'));
      offset = part.next_offset;
    }
    assert.deepEqual(Buffer.concat(recovered), Buffer.from(f.state.result));
  });

  it('does not submit a generation during chunk recovery', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    f.fetch.mock.resetCalls();
    await f.call('compose_result_chunk', { ...ref, offset: 0 });
    assert.equal(f.requests('/flux-3-image').length, 0);
  });

  it('rejects negative chunk offsets', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    assert.equal(
      (await f.api('compose_result_chunk', { ...ref, offset: -1 })).status,
      400,
    );
  });

  it('streams the stored bytes to the signed-in owner', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const response = await f.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), f.state.result);
  });

  it('denies image downloads to a different user', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const response = await f.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
      user: 'bob',
    });
    assert.equal(response.status, 400);
  });
});
