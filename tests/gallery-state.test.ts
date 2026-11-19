import { describe, it } from '@effect/vitest';
import { Array, Effect, Option, String } from 'effect';
import { expect } from 'vite-plus/test';

import { jobKey, viewUrl } from './helpers/addresses.ts';
import { storedJson, storeJson } from './helpers/bucket.ts';
import { type Studio, studio } from './helpers/studio.ts';
import { TEST_KEY } from './helpers/tool-calls.ts';
import { responseText } from './helpers/transport.ts';

import actions from '@/features/generations/ui/generation-card-actions.module.css';

/**
 * Generation record of the shared test draft; it is pending unless a status is given.
 */
interface SavedGeneration {
  readonly created: string;
  readonly id: string;
  readonly status?: string;
}

/**
 * Stores a generation record of the shared test draft.
 */
const save = (fixture: Studio, { created, id, status = 'Pending' }: SavedGeneration) => {
  return storeJson(fixture.bucket, jobKey({ draft_id: 'draft', request_id: id }), { created, draft_id: 'draft', id, resolution: '2k', status });
};

/**
 * Stores many generations created on the same day.
 */
const saveMany = (fixture: Studio, count: number) => {
  return Effect.forEach(
    Array.range(0, count - 1),
    (index) => {
      return save(fixture, { created: '2026-11-18', id: `job-${index}` });
    },
    { concurrency: 1, discard: true },
  );
};

/**
 * HTML of a Studio page.
 */
const html = Effect.fn('html')(function* (fixture: Studio, path = '/generations') {
  const response = yield* fixture.get(path);

  return yield* responseText(response);
});

/**
 * Every capture of a pattern's first group in a page.
 */
const capturesOf = (page: string, pattern: RegExp) => {
  return Array.map(Array.fromIterable(String.matchAll(pattern)(page)), (match) => {
    return match[1];
  });
};

/**
 * Text of a pattern's first match in a page.
 */
const firstMatch = (page: string, pattern: RegExp) => {
  return Option.map(String.match(pattern)(page), ([match]) => {
    return match;
  });
};

describe('Server-owned Remix library state', () => {
  it.effect('sorts the current page newest first', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* save(fixture, { created: '2026-11-15', id: 'old' });
      yield* save(fixture, { created: '2026-11-18', id: 'new' });
      const page = yield* html(fixture);
      expect(capturesOf(page, /<time[^>]*>([^<]*)<\/time>/gu)).toStrictEqual(['18 Nov 2026', '15 Nov 2026']);
    });
  });

  it.effect('does not mutate persisted entries when rendering their order', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* save(fixture, { created: '2026-11-15', id: 'old' });
      const key = jobKey({ draft_id: 'draft', request_id: 'old' });
      const before = yield* storedJson(fixture.bucket, key);
      yield* html(fixture);
      const after = yield* storedJson(fixture.bucket, key);
      expect(after).toStrictEqual(before);
    });
  });

  it.effect('renders a native next-page link when more entries exist', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* saveMany(fixture, 55);
      const page = yield* html(fixture);
      expect(Option.getOrUndefined(firstMatch(page, /<a\b[^>]*\bid="more"[^>]*>/u))).toMatch(/\bhref="\/generations\?cursor=/u);
    });
  });

  it.effect('renders the next saved page through its cursor URL', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* saveMany(fixture, 55);
      const first = yield* fixture.tool('compose_generations');
      const page = yield* html(fixture, `/generations?cursor=${encodeURIComponent(first.next_cursor)}`);
      expect(page).toMatch(/5 generations shown/u);
    });
  });

  it.effect('does not duplicate a request within a rendered page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* save(fixture, { created: '2026-11-18', id: 'job' });
      const page = yield* html(fixture);
      expect(Array.fromIterable(String.matchAll(/<article\b/gu)(page))).toHaveLength(1);
    });
  });

  it.effect('reflects current saved status on a new page request', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* save(fixture, { created: '2026-11-18', id: 'job' });
      yield* html(fixture);
      yield* save(fixture, { created: '2026-11-18', id: 'job', status: 'Failed' });
      const page = yield* html(fixture);
      expect(page).toMatch(/>Failed</u);
    });
  });

  it.effect('shows a useful empty-library state before hydration', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const page = yield* html(fixture);
      expect(page).toMatch(/Your collection starts here/u);
    });
  });

  it.effect('does not serialize a saved connection key into page HTML', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.connect;
      const page = yield* html(fixture, '/connect');
      expect(page).not.toContain(TEST_KEY);
    });
  });

  it.effect('deletes only the selected draft and request pair from the rendered library', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const first = yield* fixture.completed;
      const second = yield* fixture.completed;
      const client = yield* fixture.rpc();
      yield* client.DeleteGeneration(first.ref);
      const page = yield* html(fixture);
      expect(capturesOf(page, new RegExp(`<a\\b(?=[^>]*\\bclass="${actions.view}")(?=[^>]*\\bhref="([^"]+)")[^>]*>`, 'gu'))).toStrictEqual([viewUrl(second.ref)]);
    });
  });
});
