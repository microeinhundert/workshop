import { describe, expect, it } from 'vite-plus/test';

import { caption, layout } from './helpers/images';
import { studio } from './helpers/studio';

type Fixture = ReturnType<typeof studio>;

interface Ref {
  draft_id: string;
  request_id: string;
}

const editArguments = (ref: Ref) => {
  return {
    draft_id: ref.draft_id,
    instruction: 'Extend the hair to the knees',
    source_request_id: ref.request_id,
  };
};

const submittedPayload = (fixture: Fixture): any => {
  return JSON.parse(fixture.requests('/flux-3-image').at(-1)?.init?.body as string);
};

const storedJson = async (fixture: Fixture, key: string): Promise<any> => {
  return await (await fixture.bucket.get(key))?.json();
};

const historicalVersion = async (fixture: Fixture) => {
  const { draft, ref } = await fixture.completed();
  const child = await fixture.tool('compose_edit', editArguments(ref));
  await fixture.tool('compose_update', { draft_id: child.id, prompt: caption });
  const childRef = { draft_id: child.id, request_id: 'old-edit' };
  await fixture.tool('compose_generate', childRef);
  await fixture.tool('compose_poll', childRef);
  const key = `users/alice/jobs/${child.id}/old-edit`;
  const record = await storedJson(fixture, key);
  delete record.input.reference_mode;
  record.input.scene = { id: 'historical-output', mime: 'image/png' };
  await fixture.bucket.put(key, JSON.stringify(record));
  return { childRef, draft, key, record, ref };
};

describe('Follow-up editing', () => {
  it('rejects edits of an unfinished generation', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    expect((await fixture.api('compose_edit', editArguments(ref))).status).toBe(409);
  });

  it('records both source IDs in the child draft’s parent', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.tool('compose_edit', editArguments(ref))).parent).toStrictEqual(ref);
  });

  it('uses the original uploaded scene in the child draft', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', editArguments(ref));
    const read = await fixture.tool('compose_read', { draft_id: child.id });
    expect(read.images.scene.data).toBe(Buffer.from(fixture.images.scene).toString('base64'));
  });

  it('uses the generation’s identity snapshot after the original draft changes', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.completed();
    const originalPerson = draft.person.id;
    await fixture.attach(draft.id, 'person');
    const child = await fixture.tool('compose_edit', editArguments(ref));
    expect(child.person.id).toBe(originalPerson);
  });

  it('retains the identity image’s bytes in the child draft', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', editArguments(ref));
    const read = await fixture.tool('compose_read', { draft_id: child.id });
    expect(read.images.person.data).toBe(Buffer.from(fixture.images.person).toString('base64'));
  });

  it('requires a revised prompt before generating a fresh version', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', editArguments(ref));
    const response = await fixture.api('compose_generate', {
      draft_id: child.id,
      request_id: 'edit-1',
    });
    expect(response.status).toBe(400);
  });

  it('sends the original scene to BFL for a fresh version', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', editArguments(ref));
    await fixture.tool('compose_update', {
      boxes: layout(),
      draft_id: child.id,
      prompt: caption,
    });
    await fixture.tool('compose_generate', { draft_id: child.id, request_id: 'edit-1' });
    expect(submittedPayload(fixture).images[0]).toBe(Buffer.from(fixture.images.scene).toString('base64'));
  });

  it('sends the original identity to BFL for an edit', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', editArguments(ref));
    await fixture.tool('compose_update', {
      boxes: layout(),
      draft_id: child.id,
      prompt: caption,
    });
    await fixture.tool('compose_generate', { draft_id: child.id, request_id: 'edit-1' });
    expect(submittedPayload(fixture).images[1]).toBe(Buffer.from(fixture.images.person).toString('base64'));
  });

  it('starts from the selected version’s saved prompt after draft changes', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.completed();
    await fixture.tool('compose_update', {
      draft_id: draft.id,
      prompt: 'An unrelated later prompt with different clothing and pose.',
    });
    const child = await fixture.tool('compose_edit', editArguments(ref));
    expect(child.prompt).toBe(caption);
  });

  it('retains the original scene snapshot after draft changes', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.completed();
    await fixture.attach(draft.id, 'scene');
    const child = await fixture.tool('compose_edit', editArguments(ref));
    expect(child.scene.id).toBe(draft.scene.id);
  });

  it('sends the complete revised prompt for the fresh version', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', editArguments(ref));
    const revised = `${caption} Her straight hair reaches her knees.`;
    await fixture.tool('compose_update', { draft_id: child.id, prompt: revised });
    await fixture.tool('compose_generate', { draft_id: child.id, request_id: 'fresh-1' });
    expect(submittedPayload(fixture).prompt).toContain(revised);
  });

  it('keeps original references across repeated prompt revisions', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', editArguments(ref));
    await fixture.tool('compose_update', {
      draft_id: child.id,
      prompt: `${caption} Her hair reaches her knees.`,
    });
    const childRef = { draft_id: child.id, request_id: 'fresh-1' };
    await fixture.tool('compose_generate', childRef);
    await fixture.tool('compose_poll', childRef);
    const next = await fixture.tool('compose_edit', editArguments(childRef));
    expect(next.scene).toStrictEqual(draft.scene);
  });

  it('restores the original scene for a historical generated-base version', async () => {
    const fixture = studio();
    const { childRef, draft } = await historicalVersion(fixture);
    const next = await fixture.tool('compose_edit', editArguments(childRef));
    expect(next.scene).toStrictEqual(draft.scene);
  });

  it('clears boxes measured on a historical generated base', async () => {
    const fixture = studio();
    const { childRef } = await historicalVersion(fixture);
    const next = await fixture.tool('compose_edit', editArguments(childRef));
    expect(next.boxes).toStrictEqual([]);
  });

  it('rejects unavailable original reference ancestry', async () => {
    const fixture = studio();
    const { childRef, ref } = await historicalVersion(fixture);
    await fixture.tool('compose_delete_generation', ref);
    expect((await fixture.api('compose_edit', editArguments(childRef))).status).toBe(404);
  });

  it('rejects cyclic historical ancestry', async () => {
    const fixture = studio();
    const { childRef, key, record } = await historicalVersion(fixture);
    record.input.parent = childRef;
    await fixture.bucket.put(key, JSON.stringify(record));
    expect((await fixture.api('compose_edit', editArguments(childRef))).status).toBe(400);
  });

  it('blocks old unsubmitted drafts that still use generated bases', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', editArguments(ref));
    await fixture.tool('compose_update', { draft_id: child.id, prompt: caption });
    const key = `users/alice/drafts/${child.id}`;
    const record = await storedJson(fixture, key);
    delete record.reference_mode;
    await fixture.bucket.put(key, JSON.stringify(record));
    expect((await fixture.api('compose_generate', { draft_id: child.id, request_id: 'old-draft' })).status).toBe(400);
  });

  it('does not submit a paid job before the revised prompt is saved', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const child = await fixture.tool('compose_edit', editArguments(ref));
    fixture.fetch.mockClear();
    await fixture.api('compose_generate', { draft_id: child.id, request_id: 'blocked' });
    expect(fixture.requests('/flux-3-image')).toHaveLength(0);
  });

  it('retains creative choices from the selected generation snapshot', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.prepared();
    const choices = { clothing: 'linen', mode: 'replace', pose: 'seated' };
    await fixture.tool('compose_update', { choices, draft_id: draft.id });
    await fixture.tool('compose_generate', ref);
    fixture.state.ready = true;
    await fixture.tool('compose_poll', ref);
    await fixture.tool('compose_update', {
      choices: { pose: 'standing' },
      draft_id: draft.id,
    });
    expect((await fixture.tool('compose_edit', editArguments(ref))).choices).toStrictEqual(choices);
  });

  it('prepares a prompt revision without fetching result pixels', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.bucket.delete(`users/alice/results/${ref.draft_id}/${ref.request_id}`);
    fixture.fetch.mockClear();
    await fixture.tool('compose_edit', editArguments(ref));
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('creates independent branches from the same generation', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const first = await fixture.tool('compose_edit', editArguments(ref));
    const second = await fixture.tool('compose_edit', {
      ...editArguments(ref),
      instruction: 'Use a linen coat',
    });
    expect(first.id).not.toBe(second.id);
  });

  it('keeps the source generation in its original draft’s history', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.tool('compose_edit', editArguments(ref));
    const history = await fixture.tool('compose_history', { draft_id: ref.draft_id });
    expect(history.generations[0].request_id).toBe(ref.request_id);
  });

  it('preserves the parent draft when an edit is created', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const before = await fixture.tool('compose_read', { draft_id: ref.draft_id });
    await fixture.tool('compose_edit', editArguments(ref));
    await expect(fixture.tool('compose_read', { draft_id: ref.draft_id })).resolves.toStrictEqual(before);
  });

  it('rejects edits from another user’s draft', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.api('compose_edit', editArguments(ref), 'bob')).status).toBe(404);
  });
});
