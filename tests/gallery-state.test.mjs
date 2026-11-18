import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio, testKey } from './helpers/studio.mjs';
const save = (f, id, created) =>
  f.bucket.put(
    `users/alice/jobs/draft/${id}`,
    JSON.stringify({ id, draft_id: 'draft', status: 'Pending', created }),
  );
const html = (f, path = '/generations') =>
  f.request(path, { method: 'GET' }).then((response) => response.text());

describe('Server-owned Remix library state', () => {
  it('sorts the current page newest first', async (t) => {
    const f = studio(t);
    await save(f, 'old', '2026-11-15');
    await save(f, 'new', '2026-11-18');
    const page = await html(f);
    assert.deepEqual(
      [...page.matchAll(/<time[^>]*>([^<]*)<\/time>/g)].map((match) => match[1]),
      ['18 Nov 2026', '15 Nov 2026'],
    );
  });
  it('does not mutate persisted entries when rendering their order', async (t) => {
    const f = studio(t);
    await save(f, 'old', '2026-11-15');
    const before = await (await f.bucket.get('users/alice/jobs/draft/old')).json();
    await html(f);
    assert.deepEqual(
      await (await f.bucket.get('users/alice/jobs/draft/old')).json(),
      before,
    );
  });
  it('renders a native next-page link when more entries exist', async (t) => {
    const f = studio(t);
    for (let i = 0; i < 55; i++) await save(f, 'job-' + i, '2026-11-18');
    assert.match(await html(f), /id="more"[^>]*href="\/generations\?cursor=/);
  });
  it('renders the next saved page through its cursor URL', async (t) => {
    const f = studio(t);
    for (let i = 0; i < 55; i++) await save(f, 'job-' + i, '2026-11-18');
    const first = await f.tool('compose_generations');
    const page = await html(
      f,
      '/generations?cursor=' + encodeURIComponent(first.next_cursor),
    );
    assert.match(page, /5 generations shown/);
  });
  it('does not duplicate a request within a rendered page', async (t) => {
    const f = studio(t);
    await save(f, 'job', '2026-11-18');
    const page = await html(f);
    assert.equal((page.match(/<article>/g) || []).length, 1);
  });
  it('reflects current saved status on a new page request', async (t) => {
    const f = studio(t);
    await save(f, 'job', '2026-11-18');
    await html(f);
    await f.bucket.put(
      'users/alice/jobs/draft/job',
      JSON.stringify({
        id: 'job',
        draft_id: 'draft',
        status: 'Failed',
        created: '2026-11-18',
      }),
    );
    assert.match(await html(f), />Failed</);
  });
  it('shows a useful empty-library state before hydration', async (t) => {
    assert.match(await html(studio(t)), /Your collection starts here/);
  });
  it('does not serialize a saved connection key into page HTML', async (t) => {
    const f = studio(t);
    await f.connect();
    assert.ok(!(await html(f, '/connect')).includes(testKey));
  });
  it('deletes only the selected draft and request pair from the rendered library', async (t) => {
    const f = studio(t),
      first = await f.completed(),
      second = await f.completed();
    await f.request(
      `/actions/generations/${first.ref.draft_id}/${first.ref.request_id}/delete`,
      { body: new URLSearchParams({ returnTo: '/generations' }) },
    );
    const page = await html(f);
    assert.deepEqual(
      [
        ...page.matchAll(/<a\b(?=[^>]*\bclass="view")(?=[^>]*\bhref="([^"]+)")[^>]*>/g),
      ].map((match) => match[1]),
      [`https://test.example/results/${second.ref.draft_id}/${second.ref.request_id}`],
    );
  });
});
