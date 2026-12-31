import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { inRealTime } from '@microeinhundert/test-kit';
import { Deferred, Duration, Effect, Function, Layer, Number, Option, Ref, Stream, String } from 'effect';
import { HttpClient } from 'effect/http';
import { TestClock } from 'effect/testing';

import { type FindFile, serveStageFiles } from '#src/shared/api/stage-file-server.ts';

/**
 * The size of a Track's sound of a quarter of an hour, 16 bits and two channels at 48 kHz.
 */
const LONG_SOUND = 170_000_000;

/**
 * Serves with a finder and asks for the sound of a Track, whose bytes the answer gives as they are read.
 */
const askedForSound = Effect.fnUntraced(function* (find: FindFile) {
  const port = yield* serveStageFiles(find);

  return yield* HttpClient.get(`http://127.0.0.1:${port}/tracks/${String.repeat('0123456789abcdef', 4)}/sound.wav`);
});

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici))('Sending of a file to a Stage', (it) => {
  it.effect('reads a long sound only as fast as it is taken', () => {
    return Effect.gen(function* () {
      const piece = new Uint8Array(65_536);
      const read = yield* Ref.make(0);

      const { headers, stream } = yield* askedForSound(
        Function.constant(
          Effect.succeedSome({
            bytes: Stream.fromEffectRepeat(Effect.as(Ref.update(read, Number.sum(piece.length)), piece)).pipe(Stream.take(Math.ceil(LONG_SOUND / piece.length))),
            size: LONG_SOUND,
          }),
        ),
      );

      const pull = yield* Stream.toPull(stream);
      const first = yield* pull;

      // Live clock: whatever the server sends without being asked for more has left by then.
      yield* Duration.millis(200).pipe(Effect.sleep, TestClock.withLive);

      const taken = yield* Ref.get(read);

      assert.strictEqual(headers['content-length'], `${LONG_SOUND}`);
      assert.isAbove(first.length, 0);
      assert.isBelow(taken, LONG_SOUND / 10);
    });
  });

  it.effect('keeps what a file is read from until the file is sent', () => {
    return Effect.gen(function* () {
      const isOpen = yield* Ref.make(false);

      const { text } = yield* askedForSound(() => {
        return Effect.acquireRelease(Ref.set(isOpen, true), () => {
          return Ref.set(isOpen, false);
        }).pipe(
          Effect.as(
            Option.some({
              bytes: Stream.fromEffect(
                Effect.map(Ref.get(isOpen), (open) => {
                  return new TextEncoder().encode(open ? 'open' : 'shut');
                }),
              ),
              size: 4,
            }),
          ),
        );
      });

      const state = yield* text;

      assert.strictEqual(state, 'open');
    });
  });

  it.effect.each([
    {
      reads: 'took it whole',
      size: 4,
    },
    {
      reads: 'left in the middle of it',
      size: LONG_SOUND,
    },
  ])('lets go of what a file is read from once who asked $reads', ({ size }) => {
    return Effect.gen(function* () {
      const isReleased = yield* Deferred.make<void>();
      const piece = new Uint8Array(Number.min(size, 65_536));

      const response = yield* askedForSound(() => {
        return Effect.acquireRelease(
          Effect.succeedSome({
            bytes: Stream.succeed(piece).pipe(Stream.forever, Stream.take(Math.ceil(size / piece.length))),
            size: Math.ceil(size / piece.length) * piece.length,
          }),
          () => {
            return Deferred.succeed(isReleased, undefined);
          },
        );
      });

      yield* response.stream.pipe(Stream.take(1), Stream.runDrain);
      yield* Deferred.await(isReleased).pipe(inRealTime('letting go of the file'));
    });
  });
});
