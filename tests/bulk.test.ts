import { describe, it } from '@effect/vitest';
import { Array, Effect, HashSet, MutableRef, Option, Predicate, String } from 'effect';
import { expect } from 'vite-plus/test';

import { Generation } from '@/features/generations/model/generation';

import { generationPath, ORIGIN } from './helpers/addresses.ts';
import { afterFirstPut, keysUnder, writtenJson } from './helpers/bucket.ts';
import { imageResponse, isStatusCheck, isSubmission, readyAfter, readyStatus } from './helpers/provider.ts';
import { type Studio, studio } from './helpers/studio.ts';
import type { ToolSuccess } from './helpers/tool-results.ts';
import { responseBytes } from './helpers/transport.ts';

/**
 * Prepares a draft and starts a bulk group of the given size.
 */
const setup = Effect.fn('setup')(function* (count: number) {
  const fixture = yield* studio();
  const { ref } = yield* fixture.prepared;
  const args = { count, draft_id: ref.draft_id, request_id: 'bulk-request' };
  const group = yield* fixture.tool('compose_generate_bulk', args);

  return { args, fixture, group, ref: { draft_id: args.draft_id, request_id: args.request_id } };
});

/**
 * A started bulk group and its fixture.
 */
type BulkSetup = Effect.Success<ReturnType<typeof setup>>;

/**
 * A generation group as the bulk tools answer it.
 */
type Group = ToolSuccess<'compose_generate_bulk'>;

/**
 * One member of a generation group.
 */
type GroupMember = Group['items'][number];

/**
 * Request ID of a group member.
 */
const requestIdOf = (item: GroupMember) => {
  return item.request_id;
};

/**
 * First member of a group, the first one submitted.
 */
const firstItem = <Item>(group: { readonly items: readonly Item[] }) => {
  return Option.getOrThrow(Array.head(group.items));
};

/**
 * Last member of a group, the one still queued after the first submission window.
 */
const lastItem = (group: Group) => {
  return Option.getOrThrow(Array.last(group.items));
};

/**
 * The generation reference of a group member, as the single-generation tools address it.
 */
const memberRef = (item: GroupMember) => {
  return { draft_id: item.draft_id, request_id: item.request_id };
};

/**
 * Request IDs of every member of a group, in group order.
 */
const requestIdsOf = (group: Group) => {
  return Array.map(group.items, requestIdOf);
};

/**
 * The download path of a ready group member; a member without a download fails the test loudly.
 */
const downloadPathOf = (item: GroupMember) => {
  return Effect.map(Effect.fromNullishOr(item.download_url), (url) => {
    return new URL(url).pathname;
  });
};

/**
 * Loses every submission response while delegating other traffic to the fixture's provider stub.
 */
const loseSubmissions = (fixture: Studio) => {
  const serve = fixture.fetch.getMockImplementation();
  fixture.fetch.mockImplementation((input, init) => {
    if (isSubmission(new Request(input).url) || serve === undefined) {
      return Effect.runPromise(Effect.die(new TypeError('Lost submission response')));
    }

    return serve(input, init);
  });
};

/**
 * Provider answer that rate-limits the first status check, reports every later one as ready and serves the result image otherwise.
 */
const rateLimitedOnce = (fixture: Studio, checks: MutableRef.MutableRef<number>, url: string) => {
  if (!isStatusCheck(url)) {
    return imageResponse(fixture.state.result);
  }

  if (MutableRef.incrementAndGet(checks) === 1) {
    return new Response('', { status: 429 });
  }

  return readyStatus();
};

/**
 * Rate-limits the first status check and reports every later one as ready.
 */
const failFirstStatusCheck = (fixture: Studio) => {
  const checks = MutableRef.make(0);
  fixture.fetch.mockImplementation((input) => {
    return Effect.runPromise(
      Effect.sync(() => {
        return rateLimitedOnce(fixture, checks, new Request(input).url);
      }),
    );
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
      if (!String.endsWith(`/${queued.request_id}`)(write.key)) {
        return Effect.succeed(false);
      }

      return Effect.map(writtenJson(write, Generation), (record) => {
        return record.status === 'Submitting';
      });
    },
    fixture.tool('compose_delete_bulk', ref),
  );
};

/**
 * Bulk group whose members are polled to ready.
 */
const readyGroup = Effect.fn('readyGroup')(function* (count: number) {
  const context = yield* setup(count);
  MutableRef.set(context.fixture.state.ready, true);
  const state = yield* context.fixture.tool('compose_poll_bulk', context.ref);

  return { ...context, state };
});

describe('User-requested bulk submission', () => {
  it.effect('creates exactly the requested number of stable slots', () => {
    return Effect.gen(function* () {
      const { group } = yield* setup(7);
      expect(HashSet.size(HashSet.fromIterable(requestIdsOf(group)))).toBe(7);
    });
  });

  it.effect('bounds paid submission work per call', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* setup(7);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(3);
    });
  });

  it.effect('continues only the remaining slots with the same group ID', () => {
    return Effect.gen(function* () {
      const { args, fixture } = yield* setup(4);
      yield* fixture.tool('compose_generate_bulk', args);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(4);
    });
  });

  it.effect('does not submit again after every requested slot exists', () => {
    return Effect.gen(function* () {
      const { args, fixture } = yield* setup(2);
      yield* fixture.tool('compose_generate_bulk', args);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(2);
    });
  });

  it.effect('keeps child IDs stable when a submission call is repeated', () => {
    return Effect.gen(function* () {
      const { args, fixture, group } = yield* setup(4);
      const repeated = yield* fixture.tool('compose_generate_bulk', args);
      expect(requestIdsOf(repeated)).toStrictEqual(requestIdsOf(group));
    });
  });

  it.effect('prevents direct single-job submission of a reserved queued member', () => {
    return Effect.gen(function* () {
      const { fixture, group } = yield* setup(4);
      fixture.fetch.mockClear();
      yield* fixture.call('compose_generate', memberRef(lastItem(group)));
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect('rejects changing the count of an existing group', () => {
    return Effect.gen(function* () {
      const { args, fixture } = yield* setup(2);
      fixture.fetch.mockClear();
      yield* fixture.call('compose_generate_bulk', { ...args, count: 3 });
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect.each(
    Array.map([undefined, 0, -1, 1.5, 51, '4'], (count) => {
      return { count, label: `${count}` };
    }),
  )('rejects invalid count $label before making a provider request', ({ count }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;
      fixture.fetch.mockClear();
      expect((yield* fixture.toolError('compose_generate_bulk', { ...ref, count })).message).toMatch(/count/u);
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect('preserves the original resolution for later slots after the draft changes', () => {
    return Effect.gen(function* () {
      const { args, fixture, ref } = yield* setup(4);
      yield* fixture.tool('compose_update', { draft_id: ref.draft_id, resolution: '4k' });
      yield* fixture.tool('compose_generate_bulk', args);
      const submissions = yield* fixture.submissions;
      expect(
        Array.map(submissions, (payload) => {
          return payload.resolution;
        }),
      ).toStrictEqual(['2k', '2k', '2k', '2k']);
    });
  });

  it.effect('does not overwrite subsequent draft edits when resuming a batch', () => {
    return Effect.gen(function* () {
      const { args, fixture, ref } = yield* setup(4);
      yield* fixture.tool('compose_update', { draft_id: ref.draft_id, resolution: '4k' });
      yield* fixture.tool('compose_generate_bulk', args);
      expect((yield* fixture.tool('compose_read', { draft_id: ref.draft_id })).resolution).toBe('4k');
    });
  });

  it.effect('deduplicates concurrent submission calls', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;
      const args = { ...ref, count: 3 };
      const submit = fixture.tool('compose_generate_bulk', args);
      yield* Effect.all([submit, submit], { concurrency: 'unbounded' });
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(3);
    });
  });

  it.effect('does not retry an uncertain individual submission', () => {
    return Effect.gen(function* () {
      const { args, fixture } = yield* setup(4);
      loseSubmissions(fixture);
      yield* fixture.tool('compose_generate_bulk', args);
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_generate_bulk', args);
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect('authorizes ownership before submitting a batch', () => {
    return Effect.gen(function* () {
      const { args, fixture } = yield* setup(4);
      fixture.fetch.mockClear();
      yield* fixture.call('compose_generate_bulk', args, 'bob');
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });
});

describe('Bulk progress and grouping', () => {
  it.effect('lists one group instead of its individual members', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* setup(3);
      expect((yield* fixture.tool('compose_generations')).generations).toStrictEqual([expect.objectContaining({ kind: 'bulk' })]);
    });
  });

  it.effect('groups draft history as well as the library', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(3);
      expect((yield* fixture.tool('compose_history', { draft_id: ref.draft_id })).generations).toHaveLength(1);
    });
  });

  it.effect('gives the group one detail page URL', () => {
    return Effect.gen(function* () {
      const { group, ref } = yield* setup(4);
      expect(group.view_url).toBe(ORIGIN + generationPath('batches', ref));
    });
  });

  it.effect('does not contact BFL when reading bulk status', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_bulk_status', ref);
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect('never submits queued slots while polling', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      yield* fixture.tool('compose_poll_bulk', ref);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(3);
    });
  });

  it.effect('records successful member results independently', () => {
    return Effect.gen(function* () {
      const { state } = yield* readyGroup(3);
      expect(state.counts.ready).toBe(3);
    });
  });

  it.effect('advances through more than one polling window', () => {
    return Effect.gen(function* () {
      const { args, fixture, ref } = yield* setup(6);
      yield* fixture.tool('compose_generate_bulk', args);
      MutableRef.set(fixture.state.ready, true);
      const first = yield* fixture.tool('compose_poll_bulk', ref);
      const second = yield* fixture.tool('compose_poll_bulk', { ...ref, poll_cursor: first.next_poll_cursor });
      expect(second.counts.ready).toBe(6);
    });
  });

  it.effect('preserves successful items when one provider status check fails', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(3);
      failFirstStatusCheck(fixture);
      expect((yield* fixture.tool('compose_poll_bulk', ref)).counts.ready).toBe(2);
    });
  });

  it.effect('keeps bulk prompts out of repeated MCP progress payloads', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      const result = yield* fixture.call('compose_bulk_status', ref);
      expect(Predicate.hasProperty(result.structuredContent, 'prompt_details')).toBe(false);
    });
  });

  it.effect('offers an untouched original download for each ready member', () => {
    return Effect.gen(function* () {
      const { fixture, state } = yield* readyGroup(1);
      const path = yield* downloadPathOf(firstItem(state));
      const response = yield* fixture.get(path);
      const bytes = yield* responseBytes(response);
      expect(bytes).toStrictEqual(fixture.state.result);
    });
  });

  it.effect('makes the first ready item the group cover', () => {
    return Effect.gen(function* () {
      const { fixture, state } = yield* readyGroup(1);
      const cover = yield* Effect.fromOption(Array.head((yield* fixture.tool('compose_generations')).generations));
      expect(cover.image_url).toContain(firstItem(state).request_id);
    });
  });

  it.effect('renders a private shared detail page', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      expect((yield* fixture.get(generationPath('batches', ref))).headers.get('cache-control')).toBe('private, no-store');
    });
  });

  it.effect('does not let another user open the group page', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      expect((yield* fixture.get(generationPath('batches', ref), { user: 'bob' })).status).toBe(404);
    });
  });

  it.effect('rejects treating a group ID as an individual generation', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      fixture.fetch.mockClear();
      yield* fixture.call('compose_generate', ref);
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });
});

describe('Bulk deletion', () => {
  it.effect('removes a whole group from the library', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      yield* fixture.tool('compose_delete_bulk', ref);
      expect((yield* fixture.tool('compose_generations')).generations).toStrictEqual([]);
    });
  });

  it.effect('does not submit previously queued items after a group is deleted', () => {
    return Effect.gen(function* () {
      const { args, fixture, ref } = yield* setup(4);
      yield* fixture.tool('compose_delete_bulk', ref);
      fixture.fetch.mockClear();
      yield* fixture.call('compose_generate_bulk', args);
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect('rechecks group deletion after claiming a child and before paying for it', () => {
    return Effect.gen(function* () {
      const context = yield* setup(4);
      deleteGroupAfterClaim(context);
      yield* context.fixture.call('compose_generate_bulk', context.args);
      const submissions = yield* context.fixture.submissions;
      expect(submissions).toHaveLength(3);
    });
  });

  it.effect('reserves even the unsubmitted member IDs on group deletion', () => {
    return Effect.gen(function* () {
      const { fixture, group, ref } = yield* setup(4);
      yield* fixture.tool('compose_delete_bulk', ref);
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_generate', memberRef(lastItem(group)));
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect('allows retrying a group deletion', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      yield* fixture.tool('compose_delete_bulk', ref);
      expect((yield* fixture.tool('compose_delete_bulk', ref)).deleted).toBe(true);
    });
  });

  it.effect('retains the group when an individual member is deleted', () => {
    return Effect.gen(function* () {
      const { fixture, group } = yield* setup(2);
      yield* fixture.tool('compose_delete_generation', memberRef(firstItem(group)));
      expect((yield* fixture.tool('compose_generations')).generations).toHaveLength(1);
    });
  });

  it.effect('reports an individual deletion inside the group', () => {
    return Effect.gen(function* () {
      const { fixture, group, ref } = yield* setup(2);
      yield* fixture.tool('compose_delete_generation', memberRef(firstItem(group)));
      expect((yield* fixture.tool('compose_bulk_status', ref)).counts.deleted).toBe(1);
    });
  });

  it.effect('removes every saved member image on group deletion', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* readyGroup(2);
      yield* fixture.tool('compose_delete_bulk', ref);
      expect(keysUnder(fixture.bucket, 'users/alice/results/')).toStrictEqual([]);
    });
  });

  it.effect('does not let a late poll restore a deleted group member', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(1);
      fixture.fetch.mockImplementation(readyAfter(fixture.tool('compose_delete_bulk', ref), fixture.state.result));
      yield* fixture.call('compose_poll_bulk', ref);
      expect((yield* fixture.tool('compose_generations')).generations).toStrictEqual([]);
    });
  });
});
