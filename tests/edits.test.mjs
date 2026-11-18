import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';
import { caption, layout } from './helpers/images.mjs';

const editArguments = (ref) => ({
  draft_id: ref.draft_id,
  source_request_id: ref.request_id,
  instruction: 'Extend the hair to the knees',
});

async function historicalVersion(f) {
  const { draft, ref } = await f.completed();
  const child = await f.tool('compose_edit', editArguments(ref));
  await f.tool('compose_update', { draft_id: child.id, prompt: caption });
  const childRef = { draft_id: child.id, request_id: 'old-edit' };
  await f.tool('compose_generate', childRef);
  await f.tool('compose_poll', childRef);
  const key = `users/alice/jobs/${child.id}/old-edit`;
  const record = await (await f.bucket.get(key)).json();
  delete record.input.reference_mode;
  record.input.scene = { id: 'historical-output', mime: 'image/png' };
  await f.bucket.put(key, JSON.stringify(record));
  return { draft, ref, childRef, key, record };
}

describe('Follow-up editing', () => {
  it('rejects edits of an unfinished generation', async (t) => {
    const f = studio(t);
    const { ref } = await f.submitted();
    assert.equal((await f.api('compose_edit', editArguments(ref))).status, 409);
  });

  it('records both source IDs in the child draft’s parent', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    assert.deepEqual((await f.tool('compose_edit', editArguments(ref))).parent, ref);
  });

  it('uses the original uploaded scene in the child draft', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    const read = await f.tool('compose_read', { draft_id: child.id });
    assert.equal(
      read.images.scene.data,
      Buffer.from(f.images.scene).toString('base64'),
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

  it('requires a revised prompt before generating a fresh version', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    const response = await f.api('compose_generate', {
      draft_id: child.id,
      request_id: 'edit-1',
    });
    assert.equal(response.status, 400);
  });

  it('sends the original scene to BFL for a fresh version', async (t) => {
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
    assert.equal(payload.images[0], Buffer.from(f.images.scene).toString('base64'));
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

  it('starts from the selected version’s saved prompt after draft changes', async (t) => {
    const f = studio(t);
    const { draft, ref } = await f.completed();
    await f.tool('compose_update', {
      draft_id: draft.id,
      prompt: 'An unrelated later prompt with different clothing and pose.',
    });
    const child = await f.tool('compose_edit', editArguments(ref));
    assert.equal(child.prompt, caption);
  });

  it('retains the original scene snapshot after draft changes', async (t) => {
    const f = studio(t);
    const { draft, ref } = await f.completed();
    await f.attach(draft.id, 'scene');
    const child = await f.tool('compose_edit', editArguments(ref));
    assert.equal(child.scene.id, draft.scene.id);
  });

  it('sends the complete revised prompt for the fresh version', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    const revised = caption + ' Her straight hair reaches her knees.';
    await f.tool('compose_update', { draft_id: child.id, prompt: revised });
    await f.tool('compose_generate', { draft_id: child.id, request_id: 'fresh-1' });
    const payload = JSON.parse(f.requests('/flux-3-image').at(-1).arguments[1].body);
    assert.ok(payload.prompt.includes(revised));
  });

  it('keeps original references across repeated prompt revisions', async (t) => {
    const f = studio(t);
    const { draft, ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    await f.tool('compose_update', {
      draft_id: child.id,
      prompt: caption + ' Her hair reaches her knees.',
    });
    const childRef = { draft_id: child.id, request_id: 'fresh-1' };
    await f.tool('compose_generate', childRef);
    await f.tool('compose_poll', childRef);
    const next = await f.tool('compose_edit', editArguments(childRef));
    assert.deepEqual(next.scene, draft.scene);
  });

  it('restores the original scene for a historical generated-base version', async (t) => {
    const f = studio(t);
    const { draft, childRef } = await historicalVersion(f);
    const next = await f.tool('compose_edit', editArguments(childRef));
    assert.deepEqual(next.scene, draft.scene);
  });

  it('clears boxes measured on a historical generated base', async (t) => {
    const f = studio(t);
    const { childRef } = await historicalVersion(f);
    const next = await f.tool('compose_edit', editArguments(childRef));
    assert.deepEqual(next.boxes, []);
  });

  it('rejects unavailable original reference ancestry', async (t) => {
    const f = studio(t);
    const { ref, childRef } = await historicalVersion(f);
    await f.tool('compose_delete_generation', ref);
    assert.equal((await f.api('compose_edit', editArguments(childRef))).status, 404);
  });

  it('rejects cyclic historical ancestry', async (t) => {
    const f = studio(t);
    const { childRef, key, record } = await historicalVersion(f);
    record.input.parent = childRef;
    await f.bucket.put(key, JSON.stringify(record));
    assert.equal((await f.api('compose_edit', editArguments(childRef))).status, 400);
  });

  it('blocks old unsubmitted drafts that still use generated bases', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    await f.tool('compose_update', { draft_id: child.id, prompt: caption });
    const key = `users/alice/drafts/${child.id}`;
    const record = await (await f.bucket.get(key)).json();
    delete record.reference_mode;
    await f.bucket.put(key, JSON.stringify(record));
    assert.equal(
      (await f.api('compose_generate', { draft_id: child.id, request_id: 'old-draft' }))
        .status,
      400,
    );
  });

  it('does not submit a paid job before the revised prompt is saved', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    const child = await f.tool('compose_edit', editArguments(ref));
    f.fetch.mock.resetCalls();
    await f.api('compose_generate', { draft_id: child.id, request_id: 'blocked' });
    assert.equal(f.requests('/flux-3-image').length, 0);
  });

  it('retains creative choices from the selected generation snapshot', async (t) => {
    const f = studio(t);
    const { draft, ref } = await f.prepared();
    const choices = { mode: 'replace', pose: 'seated', clothing: 'linen' };
    await f.tool('compose_update', { draft_id: draft.id, choices });
    await f.tool('compose_generate', ref);
    f.state.ready = true;
    await f.tool('compose_poll', ref);
    await f.tool('compose_update', {
      draft_id: draft.id,
      choices: { pose: 'standing' },
    });
    assert.deepEqual(
      (await f.tool('compose_edit', editArguments(ref))).choices,
      choices,
    );
  });

  it('prepares a prompt revision without fetching result pixels', async (t) => {
    const f = studio(t);
    const { ref } = await f.completed();
    await f.bucket.delete(`users/alice/results/${ref.draft_id}/${ref.request_id}`);
    f.fetch.mock.resetCalls();
    await f.tool('compose_edit', editArguments(ref));
    assert.equal(f.fetch.mock.callCount(), 0);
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
    assert.equal((await f.api('compose_edit', editArguments(ref), 'bob')).status, 404);
  });
});
