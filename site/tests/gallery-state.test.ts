import { Array, Option, Schema, String } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { deletionPath, jobKey, viewUrl } from './helpers/addresses.ts';
import { storedJson } from './helpers/bucket.ts';
import { type Studio, studio } from './helpers/studio.ts';
import { TEST_KEY } from './helpers/tool-calls.ts';

/**
 * Encodes a generation record as the JSON text Studio stores.
 */
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Json));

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
const save = async (fixture: Studio, { created, id, status = 'Pending' }: SavedGeneration) => {
  await fixture.bucket.put(jobKey({ draft_id: 'draft', request_id: id }), encodeJson({ created, draft_id: 'draft', id, resolution: '2k', status }));
};

/**
 * Stores many generations created on the same day.
 */
const saveMany = async (fixture: Studio, count: number) => {
  for (const index of Array.range(0, count - 1)) {
    await save(fixture, { created: '2026-11-18', id: `job-${index}` });
  }
};

/**
 * HTML of a Studio page.
 */
const html = async (fixture: Studio, path = '/generations') => {
  return await (await fixture.get(path)).text();
};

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
  it('sorts the current page newest first', async () => {
    const fixture = studio();
    await save(fixture, { created: '2026-11-15', id: 'old' });
    await save(fixture, { created: '2026-11-18', id: 'new' });
    expect(capturesOf(await html(fixture), /<time[^>]*>([^<]*)<\/time>/gu)).toStrictEqual(['18 Nov 2026', '15 Nov 2026']);
  });

  it('does not mutate persisted entries when rendering their order', async () => {
    const fixture = studio();
    await save(fixture, { created: '2026-11-15', id: 'old' });
    const key = jobKey({ draft_id: 'draft', request_id: 'old' });
    const before = await storedJson(fixture.bucket, key);
    await html(fixture);
    await expect(storedJson(fixture.bucket, key)).resolves.toStrictEqual(before);
  });

  it('renders a native next-page link when more entries exist', async () => {
    const fixture = studio();
    await saveMany(fixture, 55);
    expect(Option.getOrUndefined(firstMatch(await html(fixture), /<a\b[^>]*\bid="more"[^>]*>/u))).toMatch(/\bhref="\/generations\?cursor=/u);
  });

  it('renders the next saved page through its cursor URL', async () => {
    const fixture = studio();
    await saveMany(fixture, 55);
    const first = await fixture.tool('compose_generations');
    await expect(html(fixture, `/generations?cursor=${encodeURIComponent(first.next_cursor)}`)).resolves.toMatch(/5 generations shown/u);
  });

  it('does not duplicate a request within a rendered page', async () => {
    const fixture = studio();
    await save(fixture, { created: '2026-11-18', id: 'job' });
    expect(Array.fromIterable(String.matchAll(/<article>/gu)(await html(fixture)))).toHaveLength(1);
  });

  it('reflects current saved status on a new page request', async () => {
    const fixture = studio();
    await save(fixture, { created: '2026-11-18', id: 'job' });
    await html(fixture);
    await save(fixture, { created: '2026-11-18', id: 'job', status: 'Failed' });
    await expect(html(fixture)).resolves.toMatch(/>Failed</u);
  });

  it('shows a useful empty-library state before hydration', async () => {
    await expect(html(studio())).resolves.toMatch(/Your collection starts here/u);
  });

  it('does not serialize a saved connection key into page HTML', async () => {
    const fixture = studio();
    await fixture.connect();
    await expect(html(fixture, '/connect')).resolves.not.toContain(TEST_KEY);
  });

  it('deletes only the selected draft and request pair from the rendered library', async () => {
    const fixture = studio();
    const first = await fixture.completed();
    const second = await fixture.completed();
    await fixture.request(deletionPath(first.ref), { body: new URLSearchParams({ returnTo: '/generations' }) });
    expect(capturesOf(await html(fixture), /<a\b(?=[^>]*\bclass="view")(?=[^>]*\bhref="([^"]+)")[^>]*>/gu)).toStrictEqual([viewUrl(second.ref)]);
  });
});
