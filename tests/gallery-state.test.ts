import { describe, expect, it } from 'vite-plus/test';

import { studio, testKey } from './helpers/studio.ts';

type Studio = ReturnType<typeof studio>;

const save = async (fixture: Studio, id: string, created: string) => {
  return await fixture.bucket.put(`users/alice/jobs/draft/${id}`, JSON.stringify({ created, draft_id: 'draft', id, status: 'Pending' }));
};

const html = async (fixture: Studio, path = '/generations') => {
  const response = await fixture.request(path, { method: 'GET' });
  return await response.text();
};

const readJob = async (fixture: Studio, id: string) => {
  const stored = await fixture.bucket.get(`users/alice/jobs/draft/${id}`);
  if (stored === null) {
    throw new Error(`Missing stored job ${id}`);
  }
  return await stored.json();
};

describe('Server-owned Remix library state', () => {
  it('sorts the current page newest first', async () => {
    const fixture = studio();
    await save(fixture, 'old', '2026-11-15');
    await save(fixture, 'new', '2026-11-18');
    const page = await html(fixture);
    expect(
      [...page.matchAll(/<time[^>]*>([^<]*)<\/time>/gu)].map((match) => {
        return match[1];
      }),
    ).toStrictEqual(['18 Nov 2026', '15 Nov 2026']);
  });

  it('does not mutate persisted entries when rendering their order', async () => {
    const fixture = studio();
    await save(fixture, 'old', '2026-11-15');
    const before = await readJob(fixture, 'old');
    await html(fixture);
    await expect(readJob(fixture, 'old')).resolves.toStrictEqual(before);
  });

  it('renders a native next-page link when more entries exist', async () => {
    const fixture = studio();
    for (let index = 0; index < 55; index++) {
      await save(fixture, `job-${index}`, '2026-11-18');
    }
    const moreLink = /<a\b[^>]*\bid="more"[^>]*>/u.exec(await html(fixture))?.[0];
    expect(moreLink).toMatch(/\bhref="\/generations\?cursor=/u);
  });

  it('renders the next saved page through its cursor URL', async () => {
    const fixture = studio();
    for (let index = 0; index < 55; index++) {
      await save(fixture, `job-${index}`, '2026-11-18');
    }
    const first = await fixture.tool('compose_generations');
    const page = await html(fixture, `/generations?cursor=${encodeURIComponent(first.next_cursor)}`);
    expect(page).toMatch(/5 generations shown/u);
  });

  it('does not duplicate a request within a rendered page', async () => {
    const fixture = studio();
    await save(fixture, 'job', '2026-11-18');
    const page = await html(fixture);
    expect([...page.matchAll(/<article>/gu)]).toHaveLength(1);
  });

  it('reflects current saved status on a new page request', async () => {
    const fixture = studio();
    await save(fixture, 'job', '2026-11-18');
    await html(fixture);
    await fixture.bucket.put(
      'users/alice/jobs/draft/job',
      JSON.stringify({
        created: '2026-11-18',
        draft_id: 'draft',
        id: 'job',
        status: 'Failed',
      }),
    );
    await expect(html(fixture)).resolves.toMatch(/>Failed</u);
  });

  it('shows a useful empty-library state before hydration', async () => {
    await expect(html(studio())).resolves.toMatch(/Your collection starts here/u);
  });

  it('does not serialize a saved connection key into page HTML', async () => {
    const fixture = studio();
    await fixture.connect();
    await expect(html(fixture, '/connect')).resolves.not.toContain(testKey);
  });

  it('deletes only the selected draft and request pair from the rendered library', async () => {
    const fixture = studio();
    const first = await fixture.completed();
    const second = await fixture.completed();
    await fixture.request(`/actions/generations/${first.ref.draft_id}/${first.ref.request_id}/delete`, { body: new URLSearchParams({ returnTo: '/generations' }) });
    const page = await html(fixture);
    expect(
      [...page.matchAll(/<a\b(?=[^>]*\bclass="view")(?=[^>]*\bhref="([^"]+)")[^>]*>/gu)].map((match) => {
        return match[1];
      }),
    ).toStrictEqual([`https://test.example/results/${second.ref.draft_id}/${second.ref.request_id}`]);
  });
});
