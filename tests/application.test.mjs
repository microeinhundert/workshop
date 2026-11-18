import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { application } from './helpers/application.mjs';

describe('Composition application use cases', () => {
  it('submits a repeated request ID only once', async (t) => {
    const f = application(t);
    const { ref } = await f.prepared();
    await f.app.generate(ref);
    await f.app.generate(ref);
    assert.equal(f.generator.submit.mock.callCount(), 1);
  });

  it('makes a completed result available', async (t) => {
    const f = application(t);
    const { ref } = await f.completed();
    assert.equal((await f.app.result(ref)).result.available, true);
  });

  it('keeps binary data out of a result descriptor', async (t) => {
    const f = application(t);
    const { ref } = await f.completed();
    assert.ok(!('data' in (await f.app.result(ref)).result));
  });

  it('creates a separate draft for a follow-up edit', async (t) => {
    const f = application(t);
    const { draft, ref } = await f.completed();
    const child = await f.app.edit(ref, 'Extend the hair to the knees');
    assert.notEqual(child.id, draft.id);
  });

  it('records the source generation as the edit parent', async (t) => {
    const f = application(t);
    const { ref } = await f.completed();
    const child = await f.app.edit(ref, 'Extend the hair to the knees');
    assert.deepEqual(child.parent, ref.toJSON());
  });

  it('carries the original identity reference into an edit', async (t) => {
    const f = application(t);
    const { draft, ref } = await f.completed();
    const original = await f.app.read(draft.id);
    const child = await f.app.edit(ref, 'Extend the hair to the knees');
    assert.equal(child.person.id, original.person.id);
  });

  it('retains the selected version’s layout when branching a revision', async (t) => {
    const f = application(t);
    const { draft, ref } = await f.completed();
    const original = await f.app.read(draft.id);
    assert.deepEqual((await f.app.edit(ref, 'Extend the hair')).boxes, original.boxes);
  });

  it('advances the chunk offset by the returned byte count', async (t) => {
    const f = application(t);
    const { ref } = await f.completed();
    assert.equal((await f.app.resultChunk(ref, 0)).next_offset, f.bytes.length);
  });

  it('does not submit a new generation when preparing an edit', async (t) => {
    const f = application(t);
    const { ref } = await f.completed();
    f.generator.submit.mock.resetCalls();
    await f.app.edit(ref, 'Extend the hair');
    assert.equal(f.generator.submit.mock.callCount(), 0);
  });
});
