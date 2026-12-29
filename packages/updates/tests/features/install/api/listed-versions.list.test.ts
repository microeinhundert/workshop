import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Array, ByteSize, Duration, Effect, Fiber, Layer, Queue, Struct } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';
import { Url } from 'effect/http';
import { TestClock } from 'effect/testing';

import { listReader } from '#src/features/install/api/listed-versions.ts';
import { SourceFault, VersionListUntrusted } from '#src/features/version-list/model/source-failures.ts';
import { VIEWER } from '#tests/helpers/example-products.ts';
import { A_SOURCE, askedOf, LIST_ADDRESS } from '#tests/helpers/scripted-source.ts';

/**
 * Asks a source for the viewer's Versions.
 */
const listVersions = listReader(VIEWER);

/**
 * More bytes than a list may have.
 */
const TOO_LARGE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(5));

/**
 * The body of an answer that a test feeds by hand, and the times the reader wants the next piece of it.
 */
const handFedBody = Effect.gen(function* () {
  const wanted = yield* Queue.unbounded<ReadableStreamDefaultController<Uint8Array>>();
  const context = yield* Effect.context();
  const run = Effect.runPromiseWith(context);

  const body = new ReadableStream<Uint8Array>(
    {
      pull: (controller) => {
        return run(Effect.asVoid(Queue.offer(wanted, controller)));
      },
    },
    {
      highWaterMark: 0,
    },
  );

  return {
    body,
    wanted,
  };
});

/**
 * How the list fails that a source answers with a body.
 */
const listRefusal = Effect.fnUntraced(function* (body: BodyInit) {
  const source = yield* A_SOURCE;

  const { value } = yield* askedOf(
    {
      [LIST_ADDRESS]: () => {
        return new Response(body);
      },
    },
    listVersions(source).pipe(Effect.scoped, Effect.flip),
  );

  return value;
});

layer(Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)))('Reading the Version list', (it) => {
  it.effect('asks for the list with the query of its address as it is written', () => {
    return Effect.gen(function* () {
      const address = `${LIST_ADDRESS}?name=the%20list`;
      const { publicKeys } = yield* A_SOURCE;
      const list = yield* Effect.fromResult(Url.fromString(address));

      const { asked } = yield* askedOf(
        {
          [address]: () => {
            return new Response('no list');
          },
        },
        listVersions({
          list,
          publicKeys,
        }).pipe(Effect.scoped, Effect.flip),
      );

      deepStrictEqual(Array.map(asked, Struct.get('address')), [address]);
    });
  });

  it.effect('waits for a list that arrives slowly, for as long as it goes on arriving', () => {
    return Effect.gen(function* () {
      const { body, wanted } = yield* handFedBody;
      const fiber = yield* Effect.forkChild(listRefusal(body));

      // Three pieces twenty seconds apart take longer than the source may be silent; together they are no list.
      yield* Effect.forEach(
        ['no', ' ', 'list'],
        Effect.fnUntraced(function* (piece) {
          const controller = yield* Queue.take(wanted);

          yield* TestClock.adjust(Duration.seconds(20));
          controller.enqueue(new TextEncoder().encode(piece));
        }),
        {
          concurrency: 1,
          discard: true,
        },
      );
      const last = yield* Queue.take(wanted);

      last.close();
      const refusal = yield* Fiber.join(fiber);

      assert.strictEqual(refusal._tag, 'VersionListUntrusted');
    });
  });

  it.effect('refuses a list too large to be one', () => {
    return Effect.gen(function* () {
      const refusal = yield* listRefusal(new Uint8Array(TOO_LARGE));

      deepStrictEqual(
        refusal,
        VersionListUntrusted.make({
          cause: SourceFault.make({
            message: 'The list is larger than 4 MiB.',
          }),
        }),
      );
    });
  });
});
