import { describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef, Option, Stream } from 'effect';
import { expect } from 'vite-plus/test';

import { viewUrl } from './helpers/addresses.ts';
import { studio } from './helpers/studio.ts';

/**
 * Origin of a site that must not be able to call Studio RPCs.
 */
const UNTRUSTED_ORIGIN = 'https://untrusted.example';

describe('Studio RPCs over HTTP', () => {
  it.effect('lists the signed-in user’s generations with their result pages', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const client = yield* fixture.rpc();
      const page = yield* client.ListGenerations({});

      const views = Array.map(page.generations, (card) => {
        return card.view_url;
      });

      expect(views).toStrictEqual([viewUrl(ref)]);
    });
  });

  it.effect('describes a finished result for its page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const client = yield* fixture.rpc();
      const info = yield* client.ResultInfo(ref);
      expect([info.mime, info.width, info.prompt.source]).toStrictEqual(['image/png', 640, 'submitted']);
    });
  });

  it.effect('reports a group’s saved status with its prompt', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;
      yield* fixture.tool('compose_generate_bulk', { ...ref, count: 2 });
      const client = yield* fixture.rpc();
      const group = yield* client.GroupStatus(ref);
      expect([group.count, group.items.length, group.prompt_details.source]).toStrictEqual([2, 2, 'submitted']);
    });
  });

  it.effect('streams a group’s progress until it settles', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;
      yield* fixture.tool('compose_generate_bulk', { ...ref, count: 1 });
      MutableRef.set(fixture.state.ready, true);
      const client = yield* fixture.rpc();
      const states = yield* Stream.runCollect(client.GroupProgress(ref));

      const settled = Option.map(Array.last(states), (state) => {
        return [state.counts.ready, state.polling.continue_polling];
      });

      expect(settled).toStrictEqual(Option.some([1, false]));
    });
  });

  it.effect('does not submit queued paid work while streaming group progress', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.prepared;
      yield* fixture.tool('compose_generate_bulk', { ...ref, count: 4 });
      const submitted = (yield* fixture.submissions).length;
      const client = yield* fixture.rpc();
      yield* Stream.runHead(client.GroupProgress(ref));
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(submitted);
    });
  });

  it.effect('deletes a generation and keeps its draft', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.completed;
      const client = yield* fixture.rpc();
      yield* client.DeleteGeneration(ref);
      const result = yield* fixture.toolError('compose_result', ref);
      const kept = yield* fixture.tool('compose_read', { draft_id: draft.id });
      expect([result.message, kept.id]).toStrictEqual(['Generation deleted', draft.id]);
    });
  });

  it.effect('does not delete another owner’s generation', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const intruder = yield* fixture.rpc({ user: 'bob' });
      const failure = yield* Effect.flip(intruder.DeleteGeneration(ref));
      expect([failure._tag, (yield* fixture.tool('compose_result', ref)).result.available]).toStrictEqual(['NotFoundError', true]);
    });
  });

  it.effect('keeps a generation when a cross-origin caller tries to delete it', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const intruder = yield* fixture.rpc({ requestOrigin: UNTRUSTED_ORIGIN });
      yield* Effect.flip(intruder.DeleteGeneration(ref));
      expect((yield* fixture.tool('compose_result', ref)).result.available).toBe(true);
    });
  });

  it.effect('connects and disconnects the BFL key', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const client = yield* fixture.rpc();
      const connected = yield* client.Connect({ key: 'bfl-test-private-key' });
      const disconnected = yield* client.Disconnect();
      expect([connected.connected, disconnected.connected]).toStrictEqual([true, false]);
    });
  });

  it.effect('reports a rejected key as a typed failure', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const client = yield* fixture.rpc();
      expect((yield* Effect.flip(client.Connect({ key: 'short' })))._tag).toBe('ValidationError');
    });
  });

  it.effect.each([
    ['a signed-out caller', { user: null }, 401],
    ['a cross-origin caller', { requestOrigin: UNTRUSTED_ORIGIN }, 403],
  ] as const)('refuses %s before any RPC runs', ([, caller, status]) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const client = yield* fixture.rpc(caller);
      const failure = yield* Effect.flip(client.ListGenerations({}));
      const response = yield* fixture.request('/rpc', { body: {}, ...caller });
      expect([failure._tag, response.status]).toStrictEqual(['RpcClientError', status]);
    });
  });

  it.effect('never serves RPCs through GET', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.get('/rpc')).status).toBe(405);
    });
  });
});
