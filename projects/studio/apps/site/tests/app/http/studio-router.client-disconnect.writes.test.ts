import { assert, describe, it } from '@effect/vitest';
import { createRequests } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Deferred, Duration, Effect, Fiber, Function, MutableRef, Option, Schema } from 'effect';
import { findAll } from 'effect/sql/SqlSchema';

import { AdminRoute } from '#src/shared/model/routes/server-route.ts';
import { BFL_RESULT_URL, readyStatus } from '#tests/helpers/bfl-api.ts';
import { abortableToolCall, clientConnection, droppedDuringWrite, studioWithStallableWrites } from '#tests/helpers/client-disconnect.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { settlesWithin } from '#tests/helpers/request-end.ts';
import { MIGRATION_TOKEN } from '#tests/helpers/studio-fixture.ts';

/**
 * A write to the rows of generations.
 */
const GENERATION_WRITE = /(?:INSERT INTO|UPDATE) generations/u;

/**
 * A write to the rows of drafts.
 */
const DRAFT_WRITE = /UPDATE drafts/u;

/**
 * The record of an applied schema migration.
 */
const MIGRATION_RECORD = /INSERT INTO schema_migrations/u;

/**
 * A row of the status of a generation.
 */
const StatusRowSchema = Schema.Struct({
  status: Schema.String,
});

describe('A client disconnect on a route that writes', () => {
  it.effect('deletes the generation when an MCP deletion is aborted while its record is being saved', () => {
    return Effect.gen(function* () {
      const { fixture, writes } = yield* studioWithStallableWrites(true);
      const { ref } = yield* fixture.completed;
      const client = clientConnection();
      const stall = yield* writes.stall(GENERATION_WRITE);

      yield* droppedDuringWrite(
        abortableToolCall(fixture, {
          args: ref,
          name: 'compose_delete_generation',
          signal: client.signal,
        }),
        stall,
        client,
      );

      const reader = yield* fixture.rpc();
      const page = yield* reader.ListImages({});
      assert.deepStrictEqual(page.generations, []);
    });
  });

  it.effect('applies the pending migrations when the operator request is aborted while a migration is being recorded', () => {
    return Effect.gen(function* () {
      const { database, fixture, writes } = yield* studioWithStallableWrites(false);
      const client = clientConnection();
      const stall = yield* writes.stall(MIGRATION_RECORD);

      yield* droppedDuringWrite(
        fixture.request(AdminRoute.print(AdminRoute.Migrate()), {
          headers: {
            'studio-migration-token': MIGRATION_TOKEN,
          },
          method: 'POST',
          requestOrigin: null,
          signal: client.signal,
          user: null,
        }),
        stall,
        client,
      );

      const status = yield* database.migrator.status;
      assert.deepStrictEqual(status.pending, []);
    });
  });

  it.effect('places the image on the draft when an attachment is aborted while the draft is being saved', () => {
    return Effect.gen(function* () {
      const { fixture, writes } = yield* studioWithStallableWrites(true);
      const draft = yield* fixture.tool('compose_create');
      const client = clientConnection();
      const stall = yield* writes.stall(DRAFT_WRITE);

      yield* droppedDuringWrite(
        abortableToolCall(fixture, {
          args: {
            draftId: draft.id,
            file: imageFile('scene'),
            role: 'scene',
          },
          name: 'compose_attach_image',
          signal: client.signal,
        }),
        stall,
        client,
      );

      const state = yield* fixture.tool('compose_draft_state', {
        draftId: draft.id,
      });

      assert.isDefined(state.scene);
    });
  });

  it.effect('keeps the downloaded result stored when a poll is aborted while the generation is being saved', () => {
    return Effect.gen(function* () {
      const { fixture, writes } = yield* studioWithStallableWrites(true);
      const { ref } = yield* fixture.submitted;
      MutableRef.set(fixture.state.ready, true);
      const client = clientConnection();
      const stall = yield* writes.stall(GENERATION_WRITE);

      yield* droppedDuringWrite(
        abortableToolCall(fixture, {
          args: ref,
          name: 'compose_poll',
          signal: client.signal,
        }),
        stall,
        client,
      );

      yield* fixture.tool('compose_poll', ref);
      assert.lengthOf(createRequests(fixture.fetch)(BFL_RESULT_URL), 1);
    });
  });

  it.effect('saves the provider status when a poll is aborted while the progress is being saved', () => {
    return Effect.gen(function* () {
      const { database, fixture, writes } = yield* studioWithStallableWrites(true);
      const { ref } = yield* fixture.submitted;
      answerNext(fixture.fetch, () => {
        return Promise.resolve(readyStatus('Error'));
      });
      const client = clientConnection();
      const stall = yield* writes.stall(GENERATION_WRITE);

      yield* droppedDuringWrite(
        abortableToolCall(fixture, {
          args: ref,
          name: 'compose_poll',
          signal: client.signal,
        }),
        stall,
        client,
      );

      const rows = yield* findAll({
        execute: () => {
          return database.sql`SELECT status FROM generations`;
        },
        Request: Schema.Void,
        Result: StatusRowSchema,
      })();

      assert.deepStrictEqual(
        Array.map(rows, (row) => {
          return row.status;
        }),
        ['Error'],
      );
    });
  });

  it.live('keeps the Worker alive until the aborted MCP deletion has finished writing', () => {
    return Effect.gen(function* () {
      const { fixture, writes } = yield* studioWithStallableWrites(true);
      const { ref } = yield* fixture.completed;
      const client = clientConnection();
      const stall = yield* writes.stall(GENERATION_WRITE);

      const pending = yield* abortableToolCall(fixture, {
        args: ref,
        name: 'compose_delete_generation',
        signal: client.signal,
      }).pipe(Effect.exit, Effect.forkChild);

      yield* Deferred.await(stall.entered);
      client.disconnect();

      const waitedFor = MutableRef.get(fixture.executionContext.kept);
      const kept = Option.getOrThrow(Array.last(waitedFor));
      const hasEnded = yield* Deferred.make<void>();

      yield* Effect.promise(Function.constant(kept)).pipe(Effect.andThen(Deferred.succeed(hasEnded, undefined)), Effect.forkChild);

      yield* Effect.sleep(20);
      const isEarly = yield* Deferred.isDone(hasEnded);
      assert.isFalse(isEarly);

      yield* Deferred.succeed(stall.release, undefined);
      const isSettled = yield* settlesWithin(fixture, Duration.seconds(2));
      assert.isTrue(isSettled);
      yield* Fiber.join(pending);

      const reader = yield* fixture.rpc();
      const page = yield* reader.ListImages({});
      assert.deepStrictEqual(page.generations, []);
    });
  });
});
