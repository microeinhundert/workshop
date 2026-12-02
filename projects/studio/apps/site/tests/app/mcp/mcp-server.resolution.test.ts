import { assert, describe, it } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { forgetCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, MutableRef } from 'effect';

import type { WireRef } from '#tests/helpers/addresses.ts';
import { submission } from '#tests/helpers/bfl-submissions.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';
import { storedGeneration } from '#tests/helpers/stored-records.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';

/**
 * A draft ready to generate at the default resolution.
 */
const preparedDraft = Effect.gen(function* () {
  const fixture = yield* studio();
  const { draft, ref } = yield* fixture.prepared;

  return {
    draft,
    fixture,
    ref,
  };
});

/**
 * Prepares a draft at the given resolution and submits its first generation.
 */
const submitted = Effect.fn('submitted')(function* (resolution: string) {
  const { draft, fixture, ref } = yield* preparedDraft;
  yield* fixture.tool('compose_update', {
    draftId: draft.id,
    resolution,
  });
  yield* fixture.tool('compose_generate', ref);

  return {
    draft,
    fixture,
    ref,
  };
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
 * Options of {@link editOf}: the completed generation's draft and reference, and the studio that edits it.
 */
interface EditOfOptions {
  readonly draft: {
    readonly id: string;
  };
  readonly fixture: Studio;
  readonly ref: WireRef;
}

/**
 * Starts a fresh version of a completed generation.
 */
const editOf = (context: EditOfOptions, instruction: string) => {
  return context.fixture.tool('compose_edit', {
    draftId: context.draft.id,
    instruction,
    requestId: context.ref.requestId,
  });
};

describe('Resolution overrides', () => {
  it.effect('defaults a new draft to 2k', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const draft = yield* fixture.tool('compose_create');

      assert.strictEqual(draft.resolution, '2k');
    });
  });

  it.effect('persists a requested resolution on the draft', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* preparedDraft;

      yield* fixture.tool('compose_update', {
        draftId: draft.id,
        resolution: '4k',
      });

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.strictEqual(read.resolution, '4k');
    });
  });

  it.effect('refuses an unsupported resolution as invalid tool parameters', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* preparedDraft;

      const failure = yield* fixture.toolError('compose_update', {
        draftId: draft.id,
        resolution: '8k',
      });

      assert.match(failure.message, /^Invalid parameters for tool 'compose_update'/u);
    });
  });

  it.effect('keeps the prior resolution after an invalid update', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* preparedDraft;

      yield* fixture.call('compose_update', {
        draftId: draft.id,
        resolution: '8k',
      });

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      assert.strictEqual(read.resolution, '2k');
    });
  });

  it.effect('does not contact BFL while updating resolution', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* preparedDraft;
      forgetCalls(fixture.fetch);

      yield* fixture.tool('compose_update', {
        draftId: draft.id,
        resolution: '4k',
      });

      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('does not treat resolution-like image content as an output setting', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* preparedDraft;
      yield* fixture.tool('compose_update', {
        draftId: draft.id,
        prompt: `${CAPTION} The coat has a printed label reading 4K.`,
      });

      yield* fixture.tool('compose_generate', ref);

      const sent = yield* submission(fixture, 'first');
      assert.strictEqual(sent.resolution, '2k');
    });
  });

  it.effect('retains the submitted class in the immutable generation snapshot', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* submitted('4k');

      yield* fixture.tool('compose_update', {
        draftId: draft.id,
        resolution: '1k',
      });

      const record = yield* storedGeneration(fixture, ref);
      assert.strictEqual(record.input?.resolution, '4k');
    });
  });

  it.effect('does not submit again when a repeated request has a changed draft resolution', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* submitted('4k');
      yield* fixture.tool('compose_update', {
        draftId: draft.id,
        resolution: '1k',
      });

      yield* fixture.tool('compose_generate', ref);

      const submissions = yield* fixture.submissions;
      assert.lengthOf(submissions, 1);
    });
  });

  it.effect('reports the submitted resolution in completed result metadata', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed('4k');

      const stored = yield* fixture.tool('compose_result', ref);

      assert.strictEqual(stored.resolution, '4k');
    });
  });

  it.effect('reports the submitted resolution in version history', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* completed('4k');

      const history = yield* fixture.tool('compose_history', {
        draftId: draft.id,
      });

      const entry = yield* firstOf(history.generations);
      assert.strictEqual(entry.resolution, '4k');
    });
  });

  it.effect('inherits the selected version’s resolution for a fresh follow-up', () => {
    return Effect.gen(function* () {
      const context = yield* completed('4k');
      yield* context.fixture.tool('compose_update', {
        draftId: context.draft.id,
        resolution: '1k',
      });

      const child = yield* editOf(context, 'Change the hairstyle');

      assert.strictEqual(child.resolution, '4k');
    });
  });

  it.effect('allows overriding resolution for a fresh version', () => {
    return Effect.gen(function* () {
      const context = yield* completed('4k');
      const child = yield* editOf(context, 'Render at 1k');
      yield* context.fixture.tool('compose_update', {
        draftId: child.id,
        prompt: CAPTION,
        resolution: '1k',
      });

      yield* context.fixture.tool('compose_generate', {
        draftId: child.id,
        requestId: 'resolution-version',
      });

      const sent = yield* submission(context.fixture, 'last');
      assert.strictEqual(sent.resolution, '1k');
    });
  });
});
