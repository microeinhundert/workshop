import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';
import { caption, layout } from './helpers/images.mjs';

const editArguments = (ref) => ({
  draft_id: ref.draft_id,
  source_request_id: ref.request_id,
  instruction: 'Extend the hair to the knees',
});

describe('Follow-up editing', () => {
  it('rejects edits of an unfinished generation', async (t) => {
    const f = studio(t);
    const { ref } = await f.submitted();
    assert.equal((await f.api('compose_edit', editArguments(ref))).status, 400);
  });

  it('records both source IDs in the child draft’s parent', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    assert.deepEqual((await f.tool('compose_edit', editArguments(ref))).parent, ref);
  });

  it('uses the completed output as the child draft’s scene', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    const read = await f.tool('compose_read', { draft_id: child.id });
    assert.equal(
      read.images.scene.data,
      Buffer.from(f.state.result).toString('base64'),
    );
  });

  it('uses the generation’s identity snapshot after the original draft changes', async (t) => {
    const f = studio(t);
    const { draft, ref } = await f.completed();
    const originalPerson = draft.person.id;
    await f.attach(draft.id, 'person');
    const child = await f.tool('compose_edit', editArguments(ref));
    assert.equal(child.person.id, originalPerson);
  });

  it('retains the identity image’s bytes in the child draft', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    const read = await f.tool('compose_read', { draft_id: child.id });
    assert.equal(
      read.images.person.data,
      Buffer.from(f.images.person).toString('base64'),
    );
  });

  it('requires fresh boxes before generating from an edited base', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    const response = await f.api('compose_generate', {
      draft_id: child.id,
      request_id: 'edit-1',
    });
    assert.equal(response.status, 400);
  });

  it('sends the selected generated base to BFL for an edit', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    await f.tool('compose_update', {
      draft_id: child.id,
      prompt: caption,
      boxes: layout(),
    });
    await f.tool('compose_generate', { draft_id: child.id, request_id: 'edit-1' });
    const payload = JSON.parse(f.requests('/flux-3-image').at(-1).arguments[1].body);
    assert.equal(payload.images[0], Buffer.from(f.state.result).toString('base64'));
  });

  it('sends the original identity to BFL for an edit', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    await f.tool('compose_update', {
      draft_id: child.id,
      prompt: caption,
      boxes: layout(),
    });
    await f.tool('compose_generate', { draft_id: child.id, request_id: 'edit-1' });
    const payload = JSON.parse(f.requests('/flux-3-image').at(-1).arguments[1].body);
    assert.equal(payload.images[1], Buffer.from(f.images.person).toString('base64'));
  });

  it('creates independent branches from the same generation', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const first = await f.tool('compose_edit', editArguments(ref));
    const second = await f.tool('compose_edit', {
      ...editArguments(ref),
      instruction: 'Use a linen coat',
    });
    assert.notEqual(first.id, second.id);
  });

  it('keeps the source generation in its original draft’s history', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.tool('compose_edit', editArguments(ref));
    const history = await f.tool('compose_history', { draft_id: ref.draft_id });
    assert.equal(history.generations[0].request_id, ref.request_id);
  });

  it('preserves the parent draft when an edit is created', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const before = await f.tool('compose_read', { draft_id: ref.draft_id });
    await f.tool('compose_edit', editArguments(ref));
    assert.deepEqual(await f.tool('compose_read', { draft_id: ref.draft_id }), before);
  });

  it('rejects edits from another user’s draft', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    assert.equal((await f.api('compose_edit', editArguments(ref), 'bob')).status, 400);
  });
});
