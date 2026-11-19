import { describe, it } from '@effect/vitest';
import { Array, Effect, Predicate, String } from 'effect';
import { expect } from 'vite-plus/test';

import { viewUrl } from '#tests/helpers/addresses.ts';
import { storeJson } from '#tests/helpers/bucket.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';
import { jobRecord } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import type { ToolSuccess } from '#tests/helpers/tool-results.ts';

/**
 * Number of jobs the pagination test stores, more than one gallery page holds.
 */
const PAGINATED_JOBS = 55;

/**
 * One entry of a gallery page.
 */
type GalleryEntry = ToolSuccess<'compose_generations'>['generations'][number];

/**
 * Draft ID of a gallery entry.
 */
const draftIdOf = (item: GalleryEntry) => {
  return item.draft_id;
};

/**
 * Distinct draft IDs of gallery entries, sorted.
 */
const distinctDraftIds = (items: readonly GalleryEntry[]) => {
  return Array.sort(Array.dedupe(Array.map(items, draftIdOf)), String.Order);
};

/**
 * Stores a pending job record for one numbered draft.
 */
const storePendingJob = (fixture: Studio, index: number) => {
  const draftId = `draft-${index}`;

  return storeJson(fixture.bucket, jobRecord({ draft_id: draftId, request_id: 'request' }), { created: '2026-01-01T00:00:00.000Z', draft_id: draftId, request_id: 'request', resolution: '2k', status: 'Pending' });
};

describe('Generation gallery', () => {
  it.effect('lists generations from multiple drafts', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const first = yield* fixture.completed;
      const second = yield* fixture.completed;
      const page = yield* fixture.tool('compose_generations');
      expect(distinctDraftIds(page.generations)).toStrictEqual(Array.sort([first.ref.draft_id, second.ref.draft_id], String.Order));
    });
  });

  it.effect('answers the last page without a next cursor', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.completed;
      const { structuredContent } = yield* fixture.call('compose_generations');
      expect(Predicate.hasProperty(structuredContent, 'next_cursor')).toBe(false);
    });
  });

  it.effect('paginates beyond the draft-list limit', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* Effect.forEach(
        Array.range(0, PAGINATED_JOBS - 1),
        (index) => {
          return storePendingJob(fixture, index);
        },
        { concurrency: 1, discard: true },
      );

      const first = yield* fixture.tool('compose_generations');
      const cursor = yield* Effect.fromOption(first.next_cursor);
      const second = yield* fixture.tool('compose_generations', { cursor });
      expect(distinctDraftIds(Array.appendAll(first.generations, second.generations))).toHaveLength(PAGINATED_JOBS);
    });
  });

  it.effect('isolates gallery entries by signed-in owner', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.completed;
      expect((yield* fixture.tool('compose_generations', {}, 'bob')).generations).toStrictEqual([]);
    });
  });

  it.effect('links ready generations to their detail pages', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const { generations } = yield* fixture.tool('compose_generations');
      const card = yield* Effect.fromOption(Array.head(generations));
      expect(card.view_url).toBe(viewUrl(ref));
    });
  });

  it.effect('shows each card’s prompt under the input its generation was made from', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const { structuredContent } = yield* fixture.call('compose_generations');
      expect(structuredContent).toMatchObject({ generations: [{ ...ref, input: { prompt: CAPTION } }] });
    });
  });

  it.effect('does not expose a preview link for unfinished jobs', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.submitted;
      const { generations } = yield* fixture.tool('compose_generations');
      const card = yield* Effect.fromOption(Array.head(generations));
      expect(card.image_url).toBeUndefined();
    });
  });

  it.effect('does not contact BFL while listing saved generations', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.completed;
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_generations');
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });
});
