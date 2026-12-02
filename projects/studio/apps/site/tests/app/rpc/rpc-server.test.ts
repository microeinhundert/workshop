import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Predicate, Redacted } from 'effect';

import { decodeRef, generationPath, ORIGIN, viewUrl, type WireRef } from '#tests/helpers/addresses.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Origin of a site that must not be able to call Studio RPCs.
 */
const UNTRUSTED_ORIGIN = 'https://untrusted.example';

/**
 * A fresh Studio with one completed generation, its decoded address and the result of that generation.
 */
const completedGeneration = Effect.gen(function* () {
  const fixture = yield* studio();
  const generation = yield* fixture.completed;
  const address = yield* decodeRef(generation.ref);

  return {
    address,
    fixture,
    generation,
  };
});

/**
 * The absolute URL of one file of a generation's reference image: its preview (`image`) or its original (`download`).
 */
const referenceFile = (route: string, ref: WireRef, imageNumber: number) => {
  return `${ORIGIN}${generationPath(route, ref)}/references/${imageNumber}`;
};

describe('Studio RPCs over HTTP', () => {
  it.effect('lists the signed-in user’s generations with their result pages', () => {
    return Effect.gen(function* () {
      const { fixture, generation } = yield* completedGeneration;
      const client = yield* fixture.rpc();

      const page = yield* client.ListImages({});

      const views = Array.map(page.generations, (card) => {
        return card.viewUrl;
      });

      assert.deepStrictEqual(views, [viewUrl(generation.ref)]);
    });
  });

  it.effect('describes a finished result for its page', () => {
    return Effect.gen(function* () {
      const { address, fixture } = yield* completedGeneration;
      const client = yield* fixture.rpc();

      const info = yield* client.ResultInfo(address);

      assert.deepStrictEqual([info.mime, info.width, info.prompt.source], ['image/png', 640, 'submitted']);
    });
  });

  it.effect('links each reference of a finished result to its tile preview and original download', () => {
    return Effect.gen(function* () {
      const { address, fixture } = yield* completedGeneration;
      const client = yield* fixture.rpc();

      const info = yield* client.ResultInfo(address);

      const references = Array.map(info.references, (reference) => {
        return [reference.role, reference.tag, reference.previewUrl, reference.downloadUrl];
      });

      assert.deepStrictEqual(references, [
        ['scene', 'ref_image_0', `${referenceFile('image', address, 1)}?view=tile&width=640&version=v1`, referenceFile('download', address, 1)],
        ['person', 'ref_image_1', `${referenceFile('image', address, 2)}?view=tile&width=640&version=v1`, referenceFile('download', address, 2)],
      ]);
    });
  });

  it.effect('deletes a generation and keeps its draft', () => {
    return Effect.gen(function* () {
      const { address, fixture, generation } = yield* completedGeneration;
      const client = yield* fixture.rpc();

      yield* client.DeleteGeneration(address);

      const result = yield* fixture.toolError('compose_result', generation.ref);

      const kept = yield* fixture.tool('compose_read', {
        draftId: generation.draft.id,
      });

      assert.deepStrictEqual([result.message, kept.id], ['Generation deleted', generation.draft.id]);
    });
  });

  it.effect('does not delete another owner’s generation', () => {
    return Effect.gen(function* () {
      const { address, fixture, generation } = yield* completedGeneration;

      const intruder = yield* fixture.rpc({
        user: 'bob',
      });

      const failure = yield* Effect.flip(intruder.DeleteGeneration(address));

      const kept = yield* fixture.tool('compose_result', generation.ref);
      assert.deepStrictEqual([failure._tag, kept.result.available], ['NotFoundError', true]);
    });
  });

  it.effect('marks and unmarks a favorite, which the library lists', () => {
    return Effect.gen(function* () {
      const { address, fixture } = yield* completedGeneration;
      const client = yield* fixture.rpc();

      const favorited = yield* client.Favorite(address);
      const favorites = yield* client.ListFavorites({});
      const unfavorited = yield* client.Unfavorite(address);

      assert.deepStrictEqual([Predicate.isUndefined(favorited.favoritedAt), favorites.generations.length, unfavorited], [false, 1, address]);
    });
  });

  it.effect('does not favorite another owner’s generation', () => {
    return Effect.gen(function* () {
      const { address, fixture } = yield* completedGeneration;

      const intruder = yield* fixture.rpc({
        user: 'bob',
      });

      const failure = yield* Effect.flip(intruder.Favorite(address));

      const favorites = yield* (yield* fixture.rpc()).ListFavorites({});
      assert.deepStrictEqual([failure._tag, favorites.generations.length], ['NotFoundError', 0]);
    });
  });

  it.effect('keeps a generation when a cross-origin caller tries to delete it', () => {
    return Effect.gen(function* () {
      const { address, fixture, generation } = yield* completedGeneration;

      const intruder = yield* fixture.rpc({
        requestOrigin: UNTRUSTED_ORIGIN,
      });

      yield* Effect.flip(intruder.DeleteGeneration(address));

      const kept = yield* fixture.tool('compose_result', generation.ref);
      assert.isTrue(kept.result.available);
    });
  });

  it.effect('connects and disconnects the BFL key', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const client = yield* fixture.rpc();

      const connected = yield* client.Connect({
        key: Redacted.make('bfl-test-private-key'),
      });

      const disconnected = yield* client.Disconnect();

      assert.deepStrictEqual([connected.connected, disconnected.connected], [true, false]);
    });
  });

  it.effect.each([
    {
      caller: {
        user: null,
      },
      label: 'a signed-out caller',
      status: 401,
    },
    {
      caller: {
        requestOrigin: UNTRUSTED_ORIGIN,
      },
      label: 'a cross-origin caller',
      status: 403,
    },
  ])('refuses $label before any RPC runs', ({ caller, status }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const client = yield* fixture.rpc(caller);

      const failure = yield* Effect.flip(client.ListImages({}));

      const response = yield* fixture.request('/rpc', {
        body: {},
        ...caller,
      });

      assert.deepStrictEqual([failure._tag, response.status], ['RpcClientError', status]);
    });
  });

  it.effect('never serves RPCs through GET', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/rpc');

      assert.strictEqual(response.status, 405);
    });
  });
});
