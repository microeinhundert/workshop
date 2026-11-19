import { describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef, Option } from 'effect';
import { expect } from 'vite-plus/test';

import { storedJson } from '#tests/helpers/bucket.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';
import { jobRecord } from '#tests/helpers/storage-keys.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Prepares a draft at the given resolution and submits its first generation.
 */
const submitted = Effect.fn('submitted')(function* (resolution: string) {
  const fixture = yield* studio();
  const { draft, ref } = yield* fixture.prepared;
  yield* fixture.tool('compose_update', { draft_id: draft.id, resolution });
  yield* fixture.tool('compose_generate', ref);

  return { draft, fixture, ref };
});

/**
 * Submits a generation at the given resolution and polls it to a stored result.
 */
const completed = Effect.fn('completed')(function* (resolution: string) {
  const context = yield* submitted(resolution);
  MutableRef.set(context.fixture.state.ready, true);
  yield* context.fixture.tool('compose_poll', context.ref);

  return context;
});

/**
 * Starts a fresh version of a completed generation.
 */
const editOf = (context: Effect.Success<ReturnType<typeof completed>>, instruction: string) => {
  return context.fixture.tool('compose_edit', { draft_id: context.draft.id, instruction, source_request_id: context.ref.request_id });
};

describe('Resolution overrides', () => {
  it.effect('defaults a new draft to 2k', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.tool('compose_create')).resolution).toBe('2k');
    });
  });

  it.effect('persists a requested resolution on the draft', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
      expect((yield* fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('4k');
    });
  });

  it.effect('refuses an unsupported resolution as invalid tool parameters', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      expect((yield* fixture.toolError('compose_update', { draft_id: draft.id, resolution: '8k' })).message).toMatch(/^Invalid parameters for tool 'compose_update'/u);
    });
  });

  it.effect('keeps the prior resolution after an invalid update', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      yield* fixture.call('compose_update', { draft_id: draft.id, resolution: '8k' });
      expect((yield* fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('2k');
    });
  });

  it.effect('does not contact BFL while updating resolution', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });

  it.effect('does not treat resolution-like image content as an output setting', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.prepared;
      yield* fixture.tool('compose_update', { draft_id: draft.id, prompt: `${CAPTION} The coat has a printed label reading 4K.` });
      yield* fixture.tool('compose_generate', ref);
      const submissions = yield* fixture.submissions;
      const submission = yield* Effect.fromOption(Array.head(submissions));
      expect(submission.resolution).toBe('2k');
    });
  });

  it.effect('retains the submitted class in the immutable generation snapshot', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* submitted('4k');
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
      expect((yield* storedJson(fixture.bucket, jobRecord(ref))).input?.resolution).toBe('4k');
    });
  });

  it.effect('does not submit again when a repeated request has a changed draft resolution', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* submitted('4k');
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
      yield* fixture.tool('compose_generate', ref);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(1);
    });
  });

  it.effect('reports the submitted resolution in completed result metadata', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed('4k');
      expect((yield* fixture.tool('compose_result', ref)).resolution).toBe('4k');
    });
  });

  it.effect('reports the submitted resolution in version history', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* completed('4k');
      const history = yield* fixture.tool('compose_history', { draft_id: draft.id });
      const entry = yield* Effect.fromOption(Array.head(history.generations));
      expect(entry.resolution).toBe('4k');
    });
  });

  it.effect('inherits the selected version’s resolution for a fresh follow-up', () => {
    return Effect.gen(function* () {
      const context = yield* completed('4k');
      yield* context.fixture.tool('compose_update', { draft_id: context.draft.id, resolution: '1k' });
      expect((yield* editOf(context, 'Change the hairstyle')).resolution).toBe('4k');
    });
  });

  it.effect('allows overriding resolution for a fresh version', () => {
    return Effect.gen(function* () {
      const context = yield* completed('4k');
      const child = yield* editOf(context, 'Render at 1k');
      yield* context.fixture.tool('compose_update', { draft_id: child.id, prompt: CAPTION, resolution: '1k' });
      yield* context.fixture.tool('compose_generate', { draft_id: child.id, request_id: 'resolution-version' });
      const submissions = yield* context.fixture.submissions;
      expect(Option.getOrThrow(Array.last(submissions)).resolution).toBe('1k');
    });
  });
});
