import { Array, Effect, HashSet, MutableRef, Option, String } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { generationPath, ORIGIN } from './helpers/addresses.ts';
import { afterFirstPut, keysUnder, writtenJson } from './helpers/bucket.ts';
import { imageResponse, isStatusCheck, isSubmission, readyAfter, readyStatus } from './helpers/provider.ts';
import { type Studio, studio } from './helpers/studio.ts';

/**
 * Prepares a draft and starts a bulk group of the given size.
 */
const setup = async (count = 4) => {
  const fixture = studio();
  const { ref } = await fixture.prepared();
  const args = { count, draft_id: ref.draft_id, request_id: 'bulk-request' };
  const group = await fixture.tool('compose_generate_bulk', args);

  return { args, fixture, group, ref: { draft_id: args.draft_id, request_id: args.request_id } };
};

/**
 * A started bulk group and its fixture.
 */
type BulkSetup = Awaited<ReturnType<typeof setup>>;

/**
 * Request ID of a group member.
 */
const requestIdOf = (item: any) => {
  return item.request_id;
};

/**
 * Last member of a group, the one still queued after the first submission window.
 */
const lastItem = (group: { readonly items: readonly any[] }) => {
  return Option.getOrThrow(Array.last(group.items));
};

/**
 * Request IDs of every member of a group, in group order.
 */
const requestIdsOf = (group: any) => {
  return Array.map(group.items, requestIdOf);
};

/**
 * Loses every submission response while delegating other traffic to the fixture's provider stub.
 */
const loseSubmissions = (fixture: Studio) => {
  const serve = fixture.fetch.getMockImplementation();
  fixture.fetch.mockImplementation(async (input, init) => {
    if (isSubmission(new Request(input).url) || serve === undefined) {
      throw new TypeError('Lost submission response');
    }

    return await serve(input, init);
  });
};

/**
 * Rate-limits the first status check and reports every later one as ready.
 */
const failFirstStatusCheck = (fixture: Studio) => {
  const checks = MutableRef.make(0);
  fixture.fetch.mockImplementation(async (input) => {
    if (!isStatusCheck(new Request(input).url)) {
      return await Promise.resolve(imageResponse(fixture.state.result));
    }

    if (MutableRef.incrementAndGet(checks) === 1) {
      return new Response('', { status: 429 });
    }

    return readyStatus();
  });
};

/**
 * Deletes the group right after the given queued child is claimed for submission.
 */
const deleteGroupAfterClaim = ({ fixture, group, ref }: BulkSetup) => {
  const queued = lastItem(group);
  afterFirstPut(
    fixture.bucket,
    (write) => {
      return String.endsWith(`/${queued.request_id}`)(write.key) && writtenJson(write).status === 'Submitting';
    },
    async () => {
      return await fixture.tool('compose_delete_bulk', ref);
    },
  );
};

/**
 * Bulk group whose members are polled to ready.
 */
const readyGroup = async (count: number) => {
  const context = await setup(count);
  MutableRef.set(context.fixture.state.ready, true);
  const state = await context.fixture.tool('compose_poll_bulk', context.ref);

  return { ...context, state };
};

describe('User-requested bulk submission', () => {
  it('creates exactly the requested number of stable slots', async () => {
    const { group } = await setup(7);
    expect(HashSet.size(HashSet.fromIterable(requestIdsOf(group)))).toBe(7);
  });

  it('bounds paid submission work per call', async () => {
    const { fixture } = await setup(7);
    expect(fixture.submissions()).toHaveLength(3);
  });

  it('continues only the remaining slots with the same group ID', async () => {
    const { args, fixture } = await setup(4);
    await fixture.tool('compose_generate_bulk', args);
    expect(fixture.submissions()).toHaveLength(4);
  });

  it('does not submit again after every requested slot exists', async () => {
    const { args, fixture } = await setup(2);
    await fixture.tool('compose_generate_bulk', args);
    expect(fixture.submissions()).toHaveLength(2);
  });

  it('keeps child IDs stable when a submission call is repeated', async () => {
    const { args, fixture, group } = await setup();
    const repeated = await fixture.tool('compose_generate_bulk', args);
    expect(requestIdsOf(repeated)).toStrictEqual(requestIdsOf(group));
  });

  it('prevents direct single-job submission of a reserved queued member', async () => {
    const { fixture, group } = await setup(4);
    fixture.fetch.mockClear();
    await fixture.api('compose_generate', lastItem(group));
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('rejects changing the count of an existing group', async () => {
    const { args, fixture } = await setup(2);
    fixture.fetch.mockClear();
    await fixture.api('compose_generate_bulk', { ...args, count: 3 });
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it.each(
    Array.map([undefined, 0, -1, 1.5, 51, '4'], (count) => {
      return { count, label: `${count}` };
    }),
  )('rejects invalid count $label before making a provider request', async ({ count }) => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    fixture.fetch.mockClear();
    expect((await fixture.api('compose_generate_bulk', { ...ref, count })).status).toBe(400);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('preserves the original resolution for later slots after the draft changes', async () => {
    const { args, fixture, ref } = await setup(4);
    await fixture.tool('compose_update', { draft_id: ref.draft_id, resolution: '4k' });
    await fixture.tool('compose_generate_bulk', args);
    expect(
      Array.map(fixture.submissions(), (payload) => {
        return payload.resolution;
      }),
    ).toStrictEqual(['2k', '2k', '2k', '2k']);
  });

  it('does not overwrite subsequent draft edits when resuming a batch', async () => {
    const { args, fixture, ref } = await setup(4);
    await fixture.tool('compose_update', { draft_id: ref.draft_id, resolution: '4k' });
    await fixture.tool('compose_generate_bulk', args);
    expect((await fixture.tool('compose_read', { draft_id: ref.draft_id })).resolution).toBe('4k');
  });

  it('deduplicates concurrent submission calls', async () => {
    const fixture = studio();
    const { ref } = await fixture.prepared();
    const args = { ...ref, count: 3 };

    const submit = Effect.promise(async () => {
      return await fixture.tool('compose_generate_bulk', args);
    });

    await Effect.runPromise(Effect.all([submit, submit], { concurrency: 'unbounded' }));
    expect(fixture.submissions()).toHaveLength(3);
  });

  it('does not retry an uncertain individual submission', async () => {
    const { args, fixture } = await setup(4);
    loseSubmissions(fixture);
    await fixture.tool('compose_generate_bulk', args);
    fixture.fetch.mockClear();
    await fixture.tool('compose_generate_bulk', args);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('authorizes ownership before submitting a batch', async () => {
    const { args, fixture } = await setup(4);
    fixture.fetch.mockClear();
    await fixture.api('compose_generate_bulk', args, 'bob');
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });
});

describe('Bulk progress and grouping', () => {
  it('lists one group instead of its individual members', async () => {
    const { fixture } = await setup(3);
    expect((await fixture.tool('compose_generations')).generations).toStrictEqual([expect.objectContaining({ kind: 'bulk' })]);
  });

  it('groups draft history as well as the library', async () => {
    const { fixture, ref } = await setup(3);
    expect((await fixture.tool('compose_history', { draft_id: ref.draft_id })).generations).toHaveLength(1);
  });

  it('gives the group one detail page URL', async () => {
    const { group, ref } = await setup();
    expect(group.view_url).toBe(ORIGIN + generationPath('batches', ref));
  });

  it('does not contact BFL when reading bulk status', async () => {
    const { fixture, ref } = await setup();
    fixture.fetch.mockClear();
    await fixture.tool('compose_bulk_status', ref);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('never submits queued slots while polling', async () => {
    const { fixture, ref } = await setup(4);
    await fixture.tool('compose_poll_bulk', ref);
    expect(fixture.submissions()).toHaveLength(3);
  });

  it('records successful member results independently', async () => {
    const { state } = await readyGroup(3);
    expect(state.counts.ready).toBe(3);
  });

  it('advances through more than one polling window', async () => {
    const { args, fixture, ref } = await setup(6);
    await fixture.tool('compose_generate_bulk', args);
    MutableRef.set(fixture.state.ready, true);
    const first = await fixture.tool('compose_poll_bulk', ref);
    const second = await fixture.tool('compose_poll_bulk', { ...ref, poll_cursor: first.next_poll_cursor });
    expect(second.counts.ready).toBe(6);
  });

  it('preserves successful items when one provider status check fails', async () => {
    const { fixture, ref } = await setup(3);
    failFirstStatusCheck(fixture);
    expect((await fixture.tool('compose_poll_bulk', ref)).counts.ready).toBe(2);
  });

  it('keeps bulk prompts out of repeated MCP progress payloads', async () => {
    const { fixture, ref } = await setup();
    expect((await fixture.call('compose_bulk_status', ref)).structuredContent.prompt_details).toBeUndefined();
  });

  it('offers an untouched original download for each ready member', async () => {
    const { fixture, state } = await readyGroup(1);
    const response = await fixture.get(new URL(state.items[0].download_url).pathname);
    expect(new Uint8Array(await response.arrayBuffer())).toStrictEqual(fixture.state.result);
  });

  it('makes the first ready item the group cover', async () => {
    const { fixture, state } = await readyGroup(1);
    expect((await fixture.tool('compose_generations')).generations[0].image_url).toContain(state.items[0].request_id);
  });

  it('renders a private shared detail page', async () => {
    const { fixture, ref } = await setup();
    expect((await fixture.get(generationPath('batches', ref))).headers.get('cache-control')).toBe('private, no-store');
  });

  it('does not let another user open the group page', async () => {
    const { fixture, ref } = await setup();
    expect((await fixture.get(generationPath('batches', ref), { user: 'bob' })).status).toBe(404);
  });

  it('rejects treating a group ID as an individual generation', async () => {
    const { fixture, ref } = await setup();
    fixture.fetch.mockClear();
    await fixture.api('compose_generate', ref);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });
});

describe('Bulk deletion', () => {
  it('removes a whole group from the library', async () => {
    const { fixture, ref } = await setup();
    await fixture.tool('compose_delete_bulk', ref);
    expect((await fixture.tool('compose_generations')).generations).toStrictEqual([]);
  });

  it('does not submit previously queued items after a group is deleted', async () => {
    const { args, fixture, ref } = await setup(4);
    await fixture.tool('compose_delete_bulk', ref);
    fixture.fetch.mockClear();
    await fixture.api('compose_generate_bulk', args);
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('rechecks group deletion after claiming a child and before paying for it', async () => {
    const context = await setup(4);
    deleteGroupAfterClaim(context);
    await context.fixture.api('compose_generate_bulk', context.args);
    expect(context.fixture.submissions()).toHaveLength(3);
  });

  it('reserves even the unsubmitted member IDs on group deletion', async () => {
    const { fixture, group, ref } = await setup(4);
    await fixture.tool('compose_delete_bulk', ref);
    fixture.fetch.mockClear();
    const queued = lastItem(group);
    await fixture.tool('compose_generate', { draft_id: queued.draft_id, request_id: queued.request_id });
    expect(fixture.fetch).toHaveBeenCalledTimes(0);
  });

  it('allows retrying a group deletion', async () => {
    const { fixture, ref } = await setup();
    await fixture.tool('compose_delete_bulk', ref);
    expect((await fixture.tool('compose_delete_bulk', ref)).deleted).toBe(true);
  });

  it('retains the group when an individual member is deleted', async () => {
    const { fixture, group } = await setup(2);
    await fixture.tool('compose_delete_generation', group.items[0]);
    expect((await fixture.tool('compose_generations')).generations).toHaveLength(1);
  });

  it('reports an individual deletion inside the group', async () => {
    const { fixture, group, ref } = await setup(2);
    await fixture.tool('compose_delete_generation', group.items[0]);
    expect((await fixture.tool('compose_bulk_status', ref)).counts.deleted).toBe(1);
  });

  it('removes every saved member image on group deletion', async () => {
    const { fixture, ref } = await readyGroup(2);
    await fixture.tool('compose_delete_bulk', ref);
    expect(keysUnder(fixture.bucket, 'users/alice/results/')).toStrictEqual([]);
  });

  it('does not let a late poll restore a deleted group member', async () => {
    const { fixture, ref } = await setup(1);
    fixture.fetch.mockImplementation(
      readyAfter(async () => {
        return await fixture.tool('compose_delete_bulk', ref);
      }, fixture.state.result),
    );
    await fixture.api('compose_poll_bulk', ref);
    expect((await fixture.tool('compose_generations')).generations).toStrictEqual([]);
  });
});
