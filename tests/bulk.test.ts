import { describe, it } from '@effect/vitest';
import { Array, Effect, HashSet } from 'effect';
import { expect } from 'vite-plus/test';

import { type Group, type GroupMember, lastItem, memberRef, setup } from './helpers/bulk.ts';
import { isSubmission } from './helpers/provider.ts';
import { type Studio, studio } from './helpers/studio.ts';

/**
 * Request ID of a group member.
 */
const requestIdOf = (item: GroupMember) => {
  return item.request_id;
};

/**
 * Request IDs of every member of a group, in group order.
 */
const requestIdsOf = (group: Group) => {
  return Array.map(group.items, requestIdOf);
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

  it.effect('rejects a count above the group limit before making a provider request', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;
      fixture.fetch.mockClear();
      expect((yield* fixture.toolError('compose_generate_bulk', { ...ref, count: 51 })).message).toMatch(/count/u);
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
