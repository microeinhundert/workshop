import { describe, expect, it, vi } from 'vite-plus/test';

import { studio } from './helpers/studio.ts';

type Fixture = ReturnType<typeof studio>;

type FetchImplementation = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

type StoredValue = ArrayBuffer | string | Uint8Array;

const RESULT_URL = 'https://delivery.bfl.ai/test.png';

const setup = async (count = 4) => {
  const fixture = studio();
  const { ref } = await fixture.prepared();
  const args = { count, draft_id: ref.draft_id, request_id: 'bulk-request' };
  const group = await fixture.tool('compose_generate_bulk', args);
  return {
    ...fixture,
    args,
    group,
    ref: { draft_id: args.draft_id, request_id: args.request_id },
  };
};

type BulkFixture = Awaited<ReturnType<typeof setup>>;

const urlOf = (input: RequestInfo | URL) => {
  if (input instanceof Request) {
    return input.url;
  }
  if (input instanceof URL) {
    return input.href;
  }
  return input;
};

const textOf = (value: StoredValue) => {
  if (typeof value === 'string') {
    return value;
  }
  return new TextDecoder().decode(value);
};

const requestIdOf = (item: any) => {
  return item.request_id;
};

const readyStatus = () => {
  return Response.json({ result: { sample: RESULT_URL }, status: 'Ready' });
};

const resultResponse = (fixture: Fixture) => {
  return new Response(fixture.state.result, { headers: { 'content-type': 'image/png' } });
};

/** Loses every submission response while delegating other traffic to the fixture's provider stub. */
const losingSubmissions = (fixture: Fixture): FetchImplementation => {
  const original = fixture.fetch.getMockImplementation();
  return async (input, init) => {
    if (urlOf(input).includes('/flux-3-image')) {
      throw new TypeError('Lost submission response');
    }
    if (original === undefined) {
      throw new Error('The fixture fetch stub has no implementation');
    }
    return await original(input, init);
  };
};

/** Rate-limits the first status check and reports every later one as ready. */
const failingFirstStatusCheck = (fixture: Fixture): FetchImplementation => {
  let checks = 0;
  return async (input) => {
    if (urlOf(input).includes('get_result')) {
      checks += 1;
      if (checks === 1) {
        return await Promise.resolve(new Response('', { status: 429 }));
      }
      return await Promise.resolve(readyStatus());
    }
    return await Promise.resolve(resultResponse(fixture));
  };
};

/** Reports a ready result, then deletes the group before its image download completes. */
const deletingGroupBeforeDownload = (fixture: BulkFixture): FetchImplementation => {
  return async (input) => {
    if (urlOf(input).includes('get_result')) {
      return await Promise.resolve(readyStatus());
    }
    await fixture.tool('compose_delete_bulk', fixture.ref);
    return resultResponse(fixture);
  };
};

/** Deletes the group right after the queued child is claimed for submission. */
const deletingGroupAfterClaim = (fixture: BulkFixture, queued: { request_id: string }) => {
  const original = fixture.bucket.put.bind(fixture.bucket);
  let intercepted = false;
  return async (key: string, value: StoredValue, options?: Parameters<typeof original>[2]) => {
    const written = await original(key, value, options);
    if (!intercepted && key.endsWith(`/${queued.request_id}`) && JSON.parse(textOf(value)).status === 'Submitting') {
      intercepted = true;
      await fixture.tool('compose_delete_bulk', fixture.ref);
    }
    return written;
  };
};

const submittedResolutions = (fixture: Fixture) => {
  return fixture.requests('/flux-3-image').map((call) => {
    return JSON.parse(call.init?.body as string).resolution;
  });
};

describe('User-requested bulk submission', () => {
  it('creates exactly the requested number of stable slots', async () => {
    const fixture = await setup(7);
    expect(new Set(fixture.group.items.map(requestIdOf)).size).toBe(7);
  });

  it('bounds paid submission work per call', async () => {
    const fixture = await setup(7);
    expect(fixture.requests('/flux-3-image')).toHaveLength(3);
  });

  it('continues only the remaining slots with the same group ID', async () => {
    const fixture = await setup(4);
    await fixture.tool('compose_generate_bulk', fixture.args);
    expect(fixture.requests('/flux-3-image')).toHaveLength(4);
  });

  it('does not submit again after every requested slot exists', async () => {
    const fixture = await setup(2);
    await fixture.tool('compose_generate_bulk', fixture.args);
    expect(fixture.requests('/flux-3-image')).toHaveLength(2);
  });

  it('keeps child IDs stable when a submission call is repeated', async () => {
    const fixture = await setup();
    const repeated = await fixture.tool('compose_generate_bulk', fixture.args);
    expect(repeated.items.map(requestIdOf)).toStrictEqual(fixture.group.items.map(requestIdOf));
  });

  it('prevents direct single-job submission of a reserved queued member', async () => {
    const fixture = await setup(4);
    fixture.fetch.mockClear();
    await fixture.api('compose_generate', fixture.group.items.at(-1));
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('rejects changing the count of an existing group', async () => {
    const fixture = await setup(2);
    fixture.fetch.mockClear();
    await fixture.api('compose_generate_bulk', { ...fixture.args, count: 3 });
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it.each(
    [undefined, 0, -1, 1.5, 51, '4'].map((count) => {
      return { count, label: String(count) };
    }),
  )('rejects invalid count $label before making a provider request', async ({ count }) => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    fixture.fetch.mockClear();
    const response = await fixture.api('compose_generate_bulk', { ...ref, count });
    expect(response.status).toBe(400);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('preserves the original resolution for later slots after the draft changes', async () => {
    const fixture = await setup(4);
    await fixture.tool('compose_update', { draft_id: fixture.ref.draft_id, resolution: '4k' });
    await fixture.tool('compose_generate_bulk', fixture.args);
    expect(submittedResolutions(fixture)).toStrictEqual(['2k', '2k', '2k', '2k']);
  });

  it('does not overwrite subsequent draft edits when resuming a batch', async () => {
    const fixture = await setup(4);
    await fixture.tool('compose_update', { draft_id: fixture.ref.draft_id, resolution: '4k' });
    await fixture.tool('compose_generate_bulk', fixture.args);
    expect((await fixture.tool('compose_read', { draft_id: fixture.ref.draft_id })).resolution).toBe('4k');
  });

  it('deduplicates concurrent submission calls', async () => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    const args = { ...ref, count: 3 };
    await Promise.all([fixture.tool('compose_generate_bulk', args), fixture.tool('compose_generate_bulk', args)]);
    expect(fixture.requests('/flux-3-image')).toHaveLength(3);
  });

  it('does not retry an uncertain individual submission', async () => {
    const fixture = await setup(4);
    fixture.fetch.mockImplementation(losingSubmissions(fixture));
    await fixture.tool('compose_generate_bulk', fixture.args);
    fixture.fetch.mockClear();
    await fixture.tool('compose_generate_bulk', fixture.args);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('authorizes ownership before submitting a batch', async () => {
    const fixture = await setup(4);
    fixture.fetch.mockClear();
    await fixture.api('compose_generate_bulk', fixture.args, 'bob');
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });
});

describe('Bulk progress and grouping', () => {
  it('lists one group instead of its individual members', async () => {
    const fixture = await setup(3);
    const page = await fixture.tool('compose_generations');
    expect(
      page.generations.map((item: any) => {
        return item.kind;
      }),
    ).toStrictEqual(['bulk']);
  });

  it('groups draft history as well as the library', async () => {
    const fixture = await setup(3);
    const page = await fixture.tool('compose_history', { draft_id: fixture.ref.draft_id });
    expect(page.generations).toHaveLength(1);
  });

  it('gives the group one detail page URL', async () => {
    const fixture = await setup();
    expect(fixture.group.view_url).toBe(`https://test.example/batches/${fixture.ref.draft_id}/${fixture.ref.request_id}`);
  });

  it('does not contact BFL when reading bulk status', async () => {
    const fixture = await setup();
    fixture.fetch.mockClear();
    await fixture.tool('compose_bulk_status', fixture.ref);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('never submits queued slots while polling', async () => {
    const fixture = await setup(4);
    fixture.fetch.mockClear();
    await fixture.tool('compose_poll_bulk', fixture.ref);
    expect(fixture.requests('/flux-3-image')).toHaveLength(0);
  });

  it('records successful member results independently', async () => {
    const fixture = await setup(3);
    fixture.state.ready = true;
    const state = await fixture.tool('compose_poll_bulk', fixture.ref);
    expect(state.counts.ready).toBe(3);
  });

  it('advances through more than one polling window', async () => {
    const fixture = await setup(6);
    await fixture.tool('compose_generate_bulk', fixture.args);
    fixture.state.ready = true;
    const first = await fixture.tool('compose_poll_bulk', fixture.ref);
    const second = await fixture.tool('compose_poll_bulk', {
      ...fixture.ref,
      poll_cursor: first.next_poll_cursor,
    });
    expect(second.counts.ready).toBe(6);
  });

  it('preserves successful items when one provider status check fails', async () => {
    const fixture = await setup(3);
    fixture.fetch.mockImplementation(failingFirstStatusCheck(fixture));
    const state = await fixture.tool('compose_poll_bulk', fixture.ref);
    expect(state.counts.ready).toBe(2);
  });

  it('keeps bulk prompts out of repeated MCP progress payloads', async () => {
    const fixture = await setup();
    const response = await fixture.call('compose_bulk_status', fixture.ref);
    expect(response.structuredContent.prompt_details).toBeUndefined();
  });

  it('offers an untouched original download for each ready member', async () => {
    const fixture = await setup(1);
    fixture.state.ready = true;
    const state = await fixture.tool('compose_poll_bulk', fixture.ref);
    const response = await fixture.request(new URL(state.items[0].download_url).pathname, {
      method: 'GET',
    });
    expect(new Uint8Array(await response.arrayBuffer())).toStrictEqual(fixture.state.result);
  });

  it('makes the first ready item the group cover', async () => {
    const fixture = await setup(1);
    fixture.state.ready = true;
    const state = await fixture.tool('compose_poll_bulk', fixture.ref);
    const page = await fixture.tool('compose_generations');
    expect(page.generations[0].image_url).toContain(state.items[0].request_id);
  });

  it('renders a private shared detail page', async () => {
    const fixture = await setup();
    const response = await fixture.request(new URL(fixture.group.view_url).pathname, {
      method: 'GET',
    });
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });

  it('does not let another user open the group page', async () => {
    const fixture = await setup();
    const response = await fixture.request(new URL(fixture.group.view_url).pathname, {
      method: 'GET',
      user: 'bob',
    });
    expect(response.status).toBe(404);
  });

  it('rejects treating a group ID as an individual generation', async () => {
    const fixture = await setup();
    fixture.fetch.mockClear();
    await fixture.api('compose_generate', fixture.ref);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });
});

describe('Bulk deletion', () => {
  it('removes a whole group from the library', async () => {
    const fixture = await setup();
    await fixture.tool('compose_delete_bulk', fixture.ref);
    expect((await fixture.tool('compose_generations')).generations).toStrictEqual([]);
  });

  it('does not submit previously queued items after a group is deleted', async () => {
    const fixture = await setup(4);
    await fixture.tool('compose_delete_bulk', fixture.ref);
    fixture.fetch.mockClear();
    await fixture.api('compose_generate_bulk', fixture.args);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('rechecks group deletion after claiming a child and before paying for it', async () => {
    const fixture = await setup(4);
    const interceptedPut = deletingGroupAfterClaim(fixture, fixture.group.items.at(-1));
    vi.spyOn(fixture.bucket, 'put').mockImplementation(interceptedPut);
    fixture.fetch.mockClear();
    await fixture.api('compose_generate_bulk', fixture.args);
    expect(fixture.requests('/flux-3-image')).toHaveLength(0);
  });

  it('reserves even the unsubmitted member IDs on group deletion', async () => {
    const fixture = await setup(4);
    await fixture.tool('compose_delete_bulk', fixture.ref);
    fixture.fetch.mockClear();
    const queued = fixture.group.items.at(-1);
    await fixture.tool('compose_generate', {
      draft_id: queued.draft_id,
      request_id: queued.request_id,
    });
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('allows retrying a group deletion', async () => {
    const fixture = await setup();
    await fixture.tool('compose_delete_bulk', fixture.ref);
    expect((await fixture.tool('compose_delete_bulk', fixture.ref)).deleted).toBe(true);
  });

  it('retains the group when an individual member is deleted', async () => {
    const fixture = await setup(2);
    await fixture.tool('compose_delete_generation', fixture.group.items[0]);
    expect((await fixture.tool('compose_generations')).generations).toHaveLength(1);
  });

  it('reports an individual deletion inside the group', async () => {
    const fixture = await setup(2);
    await fixture.tool('compose_delete_generation', fixture.group.items[0]);
    expect((await fixture.tool('compose_bulk_status', fixture.ref)).counts.deleted).toBe(1);
  });

  it('removes every saved member image on group deletion', async () => {
    const fixture = await setup(2);
    fixture.state.ready = true;
    await fixture.tool('compose_poll_bulk', fixture.ref);
    await fixture.tool('compose_delete_bulk', fixture.ref);
    const keys = [...fixture.bucket.objects.keys()].filter((key) => {
      return key.startsWith('users/alice/results/');
    });
    expect(keys).toStrictEqual([]);
  });

  it('does not let a late poll restore a deleted group member', async () => {
    const fixture = await setup(1);
    fixture.fetch.mockImplementation(deletingGroupBeforeDownload(fixture));
    await fixture.api('compose_poll_bulk', fixture.ref);
    expect((await fixture.tool('compose_generations')).generations).toStrictEqual([]);
  });
});
