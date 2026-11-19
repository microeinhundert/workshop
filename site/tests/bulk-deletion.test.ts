import { describe, it } from '@effect/vitest';
import { Array, Effect, String } from 'effect';
import { expect } from 'vite-plus/test';

import { Generation } from '@/features/generations/model/generation';

import { afterFirstPut, keysUnder, writtenJson } from './helpers/bucket.ts';
import { type BulkSetup, lastItem, memberRef, readyGroup, setup } from './helpers/bulk.ts';
import { readyAfter } from './helpers/provider.ts';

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
      const member = yield* Effect.fromOption(Array.head(group.items));
      yield* fixture.tool('compose_delete_generation', memberRef(member));
      expect((yield* fixture.tool('compose_generations')).generations).toHaveLength(1);
    });
  });

  it.effect('reports an individual deletion inside the group', () => {
    return Effect.gen(function* () {
      const { fixture, group, ref } = yield* setup(2);
      const member = yield* Effect.fromOption(Array.head(group.items));
      yield* fixture.tool('compose_delete_generation', memberRef(member));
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
