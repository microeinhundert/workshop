import { layer } from '@effect/vitest';
import { assertTrue, deepStrictEqual, strictEqual } from '@effect/vitest/utils';
import { Effect, Exit, Option, String } from 'effect';

import { ApplicationFixture, applicationLayer, detached } from '#tests/helpers/application-fixture.ts';
import { listedCover, memberRef, startedGroup } from '#tests/helpers/application-scenarios.ts';
import { keysUnder } from '#tests/helpers/bucket.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';
import { afterFirstPut, writtenJson } from '#tests/helpers/put-hooks.ts';
import { GenerationRecordSchema } from '@/features/generations/model/generation-record';
import { ProviderObservationSchema } from '@/features/generations/model/provider-outcome';
import type { GenerationRef } from '@/shared/model/identifiers';

/**
 * Deletes the group right after the given queued member is claimed for submission, before it is paid for.
 */
const deleteGroupAfterClaim = Effect.fn('deleteGroupAfterClaim')(function* (ref: GenerationRef, member: GenerationRef) {
  const fixture = yield* ApplicationFixture;

  const deletion = yield* detached((app) => {
    return app.deleteGroup(ref);
  });

  afterFirstPut(
    fixture.ports.bucket,
    (write) => {
      if (!String.endsWith(`/${member.requestId}`)(write.key)) {
        return Effect.succeed(false);
      }

      return Effect.map(writtenJson(write, GenerationRecordSchema), (record) => {
        return record.status === 'Submitting';
      });
    },
    deletion,
  );
});

/**
 * Makes the provider delete the group during a status check and then report the member as ready, as a late poll
 * would.
 */
const deleteGroupDuringStatusCheck = Effect.fn('deleteGroupDuringStatusCheck')(function* (ref: GenerationRef) {
  const fixture = yield* ApplicationFixture;

  const deletion = yield* detached((app) => {
    return app.deleteGroup(ref);
  });

  fixture.generator.poll.mockReturnValue(Effect.andThen(Effect.orDie(deletion), Effect.succeed(ProviderObservationSchema.make({ result: Option.some({ sample: 'late-result' }), status: 'Ready' }))));
});

layer(applicationLayer, { buildPerTest: true })('Generation group deletion', (it) => {
  it.effect('removes a whole group from the library', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);
      yield* app.deleteGroup(ref);
      deepStrictEqual((yield* app.listGenerations()).generations, []);
    });
  });

  it.effect('does not submit queued members after the group is deleted', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);
      yield* app.deleteGroup(ref);
      yield* Effect.exit(app.submitGroup(ref, 4));
      yield* expectSubmissions(3);
    });
  });

  it.effect('rechecks the group after claiming a member and before paying for it', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(4);
      const member = yield* memberRef(group, 3);
      yield* deleteGroupAfterClaim(ref, member);
      yield* Effect.exit(app.submitGroup(ref, 4));
      yield* expectSubmissions(3);
    });
  });

  it.effect('reserves even the unsubmitted member IDs', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(4);
      yield* app.deleteGroup(ref);
      const member = yield* memberRef(group, 3);
      yield* Effect.exit(app.generate(member));
      yield* expectSubmissions(3);
    });
  });

  it.effect('allows retrying a group deletion', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* startedGroup(4);
      yield* app.deleteGroup(ref);
      assertTrue((yield* app.deleteGroup(ref)).deleted);
    });
  });

  it.effect('removes every saved member image', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, ref } = yield* startedGroup(2);
      yield* app.pollGroup(ref, 0);
      yield* app.deleteGroup(ref);
      deepStrictEqual(keysUnder(fixture.ports.bucket, 'users/alice/results/'), []);
    });
  });

  it.effect('does not let a late poll restore a deleted group member', () => {
    return Effect.gen(function* () {
      const fixture = yield* ApplicationFixture;
      const { app, group, ref } = yield* startedGroup(1);
      const member = yield* memberRef(group, 0);
      yield* deleteGroupDuringStatusCheck(ref);
      const polled = yield* Effect.exit(app.pollGroup(ref, 0));
      assertTrue(Exit.isFailure(polled));

      const stored = yield* fixture.ports.generations.get(member);

      const isTombstone = Option.exists(stored, (record) => {
        return record.isDeleted;
      });

      deepStrictEqual([isTombstone, keysUnder(fixture.ports.bucket, 'users/alice/results/')], [true, []]);
    });
  });

  it.effect('keeps the group when one member is deleted', () => {
    return Effect.gen(function* () {
      const { app, group } = yield* startedGroup(2);
      const member = yield* memberRef(group, 0);
      yield* app.deleteGeneration(member);
      strictEqual((yield* app.listGenerations()).generations.length, 1);
    });
  });

  it.effect('counts a deleted member in the group’s status', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);
      const member = yield* memberRef(group, 0);
      yield* app.deleteGeneration(member);
      strictEqual((yield* app.groupStatus(ref)).counts.deleted, 1);
    });
  });

  it.effect('moves the listed group’s cover when its cover member is deleted', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);
      yield* app.pollGroup(ref, 0);
      const member = yield* memberRef(group, 0);
      yield* app.deleteGeneration(member);
      const remaining = yield* memberRef(group, 1);
      const cover = yield* listedCover(app);
      deepStrictEqual(cover, Option.some(remaining.requestId));
    });
  });
});
