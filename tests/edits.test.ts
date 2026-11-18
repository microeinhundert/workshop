import { Array, MutableRef, Option, Struct } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { draftKey, jobKey, resultKey, type WireRef } from './helpers/addresses.ts';
import { reviseJson } from './helpers/bucket.ts';
import { CAPTION, layout } from './helpers/images.ts';
import { type Studio, studio } from './helpers/studio.ts';
import type { WireArguments } from './helpers/wire.ts';

/**
 * Tool arguments that start a follow-up edit of a generation.
 */
const editArguments = (ref: WireRef, instruction = 'Extend the hair to the knees') => {
  return { draft_id: ref.draft_id, instruction, source_request_id: ref.request_id };
};

/**
 * Completes a generation and starts a follow-up draft from it.
 */
const editedCompletion = async () => {
  const fixture = studio();
  const { draft, ref } = await fixture.completed();
  const child = await fixture.tool('compose_edit', editArguments(ref));

  return { child, draft, fixture, ref };
};

/**
 * Revises a follow-up draft and submits it as a fresh version.
 */
const generateVersion = async (fixture: Studio, childRef: WireRef, update: WireArguments) => {
  await fixture.tool('compose_update', { draft_id: childRef.draft_id, ...update });
  await fixture.tool('compose_generate', childRef);

  return childRef;
};

/**
 * Parsed body of the most recent paid BFL submission.
 */
const lastSubmission = (fixture: Studio) => {
  return Option.getOrThrow(Array.last(fixture.submissions()));
};

/**
 * Completes a follow-up version, then rewrites it as a record from before original-reference tracking.
 */
const historicalVersion = async () => {
  const context = await editedCompletion();
  const childRef = await generateVersion(context.fixture, { draft_id: context.child.id, request_id: 'old-edit' }, { prompt: CAPTION });
  await context.fixture.tool('compose_poll', childRef);

  const record = await reviseJson(context.fixture.bucket, jobKey(childRef), (stored) => {
    return { ...stored, input: { ...Struct.omit(stored.input, ['reference_mode']), scene: { id: 'historical-output', mime: 'image/png' } } };
  });

  return { ...context, childRef, record };
};

describe('Follow-up editing', () => {
  it('rejects edits of an unfinished generation', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    expect((await fixture.api('compose_edit', editArguments(ref))).status).toBe(409);
  });

  it('records both source IDs in the child draft’s parent', async () => {
    const { child, ref } = await editedCompletion();
    expect(child.parent).toStrictEqual(ref);
  });

  it('uses the original uploaded scene in the child draft', async () => {
    const { child, fixture } = await editedCompletion();
    expect((await fixture.tool('compose_read', { draft_id: child.id })).images.scene.data).toBe(fixture.encodedImage('scene'));
  });

  it('uses the generation’s identity snapshot after the original draft changes', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.completed();
    await fixture.attach(draft.id, 'person');
    expect((await fixture.tool('compose_edit', editArguments(ref))).person.id).toBe(draft.person.id);
  });

  it('retains the identity image’s bytes in the child draft', async () => {
    const { child, fixture } = await editedCompletion();
    expect((await fixture.tool('compose_read', { draft_id: child.id })).images.person.data).toBe(fixture.encodedImage('person'));
  });

  it('requires a revised prompt before generating a fresh version', async () => {
    const { child, fixture } = await editedCompletion();
    expect((await fixture.api('compose_generate', { draft_id: child.id, request_id: 'edit-1' })).status).toBe(400);
  });

  it.each<readonly [string, keyof Studio['images'], number]>([
    ['scene', 'scene', 0],
    ['identity', 'person', 1],
  ])('sends the original %s to BFL for a fresh version', async (_, role, index) => {
    const { child, fixture } = await editedCompletion();
    await generateVersion(fixture, { draft_id: child.id, request_id: 'edit-1' }, { boxes: layout(), prompt: CAPTION });
    expect(lastSubmission(fixture).images[index]).toBe(fixture.encodedImage(role));
  });

  it('starts from the selected version’s saved prompt after draft changes', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.completed();
    await fixture.tool('compose_update', { draft_id: draft.id, prompt: 'An unrelated later prompt with different clothing and pose.' });
    expect((await fixture.tool('compose_edit', editArguments(ref))).prompt).toBe(CAPTION);
  });

  it('retains the original scene snapshot after draft changes', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.completed();
    await fixture.attach(draft.id, 'scene');
    expect((await fixture.tool('compose_edit', editArguments(ref))).scene.id).toBe(draft.scene.id);
  });

  it('sends the complete revised prompt for the fresh version', async () => {
    const { child, fixture } = await editedCompletion();
    const revised = `${CAPTION} Her straight hair reaches her knees.`;
    await generateVersion(fixture, { draft_id: child.id, request_id: 'fresh-1' }, { prompt: revised });
    expect(lastSubmission(fixture).prompt).toContain(revised);
  });

  it('keeps original references across repeated prompt revisions', async () => {
    const { child, draft, fixture } = await editedCompletion();
    const childRef = await generateVersion(fixture, { draft_id: child.id, request_id: 'fresh-1' }, { prompt: `${CAPTION} Her hair reaches her knees.` });
    await fixture.tool('compose_poll', childRef);
    expect((await fixture.tool('compose_edit', editArguments(childRef))).scene).toStrictEqual(draft.scene);
  });

  it('restores the original scene for a historical generated-base version', async () => {
    const { childRef, draft, fixture } = await historicalVersion();
    expect((await fixture.tool('compose_edit', editArguments(childRef))).scene).toStrictEqual(draft.scene);
  });

  it('clears boxes measured on a historical generated base', async () => {
    const { childRef, fixture } = await historicalVersion();
    expect((await fixture.tool('compose_edit', editArguments(childRef))).boxes).toStrictEqual([]);
  });

  it('rejects unavailable original reference ancestry', async () => {
    const { childRef, fixture, ref } = await historicalVersion();
    await fixture.tool('compose_delete_generation', ref);
    expect((await fixture.api('compose_edit', editArguments(childRef))).status).toBe(404);
  });

  it('rejects cyclic historical ancestry', async () => {
    const { childRef, fixture } = await historicalVersion();
    await reviseJson(fixture.bucket, jobKey(childRef), (record) => {
      return { ...record, input: { ...record.input, parent: childRef } };
    });
    expect((await fixture.api('compose_edit', editArguments(childRef))).status).toBe(400);
  });

  it('blocks old unsubmitted drafts that still use generated bases', async () => {
    const { child, fixture } = await editedCompletion();
    await fixture.tool('compose_update', { draft_id: child.id, prompt: CAPTION });
    await reviseJson(fixture.bucket, draftKey(child.id), (record) => {
      return Struct.omit(record, ['reference_mode']);
    });
    expect((await fixture.api('compose_generate', { draft_id: child.id, request_id: 'old-draft' })).status).toBe(400);
  });

  it('does not submit a paid job before the revised prompt is saved', async () => {
    const { child, fixture } = await editedCompletion();
    await fixture.api('compose_generate', { draft_id: child.id, request_id: 'blocked' });
    expect(fixture.submissions()).toHaveLength(1);
  });

  it('retains creative choices from the selected generation snapshot', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.prepared();
    const choices = { clothing: 'linen', mode: 'replace', pose: 'seated' };
    await fixture.tool('compose_update', { choices, draft_id: draft.id });
    await fixture.tool('compose_generate', ref);
    MutableRef.set(fixture.state.ready, true);
    await fixture.tool('compose_poll', ref);
    await fixture.tool('compose_update', { choices: { pose: 'standing' }, draft_id: draft.id });
    expect((await fixture.tool('compose_edit', editArguments(ref))).choices).toStrictEqual(choices);
  });

  it('prepares a prompt revision without fetching result pixels', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.bucket.delete(resultKey(ref));
    fixture.fetch.mockClear();
    await fixture.tool('compose_edit', editArguments(ref));
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('creates independent branches from the same generation', async () => {
    const { child, fixture, ref } = await editedCompletion();
    expect((await fixture.tool('compose_edit', editArguments(ref, 'Use a linen coat'))).id).not.toBe(child.id);
  });

  it('keeps the source generation in its original draft’s history', async () => {
    const { fixture, ref } = await editedCompletion();
    expect((await fixture.tool('compose_history', { draft_id: ref.draft_id })).generations[0].request_id).toBe(ref.request_id);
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
