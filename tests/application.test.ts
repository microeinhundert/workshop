import { describe, expect, it } from 'vite-plus/test';

import { application } from './helpers/application.ts';

describe('Composition application use cases', () => {
  it('submits a repeated request ID only once', async () => {
    const fixture = application();
    const { ref } = await fixture.prepared();
    await fixture.app.generate(ref);
    await fixture.app.generate(ref);
    expect(fixture.generator.submit).toHaveBeenCalledTimes(1);
  });

  it('makes a completed result available', async () => {
    const fixture = application();
    const { ref } = await fixture.completed();
    expect((await fixture.app.result(ref)).result.available).toBe(true);
  });

  it('keeps binary data out of a result descriptor', async () => {
    const fixture = application();
    const { ref } = await fixture.completed();
    expect((await fixture.app.result(ref)).result).not.toHaveProperty('data');
  });

  it('creates a separate draft for a follow-up edit', async () => {
    const fixture = application();
    const { draft, ref } = await fixture.completed();
    const child = await fixture.app.edit(ref, 'Extend the hair to the knees');
    expect(child.id).not.toBe(draft.id);
  });

  it('records the source generation as the edit parent', async () => {
    const fixture = application();
    const { ref } = await fixture.completed();
    const child = await fixture.app.edit(ref, 'Extend the hair to the knees');
    expect(child.parent).toStrictEqual(ref.toJSON());
  });

  it('carries the original identity reference into an edit', async () => {
    const fixture = application();
    const { draft, ref } = await fixture.completed();
    const original = await fixture.app.read(draft.id);
    const child = await fixture.app.edit(ref, 'Extend the hair to the knees');
    expect(child.person?.id).toBe(original.person?.id);
  });

  it('retains the selected version’s layout when branching a revision', async () => {
    const fixture = application();
    const { draft, ref } = await fixture.completed();
    const original = await fixture.app.read(draft.id);
    expect((await fixture.app.edit(ref, 'Extend the hair')).boxes).toStrictEqual(original.boxes);
  });

  it('advances the chunk offset by the returned byte count', async () => {
    const fixture = application();
    const { ref } = await fixture.completed();
    expect((await fixture.app.resultChunk(ref, 0)).next_offset).toBe(fixture.bytes.length);
  });

  it('does not submit a new generation when preparing an edit', async () => {
    const fixture = application();
    const { ref } = await fixture.completed();
    fixture.generator.submit.mockClear();
    await fixture.app.edit(ref, 'Extend the hair');
    expect(fixture.generator.submit).not.toHaveBeenCalled();
  });
});
