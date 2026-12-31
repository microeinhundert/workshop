import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { printedText, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, FileSystem, Layer, pipe, Ref, Stream, String } from 'effect';
import { HttpClient } from 'effect/http';
import { TestClock, TestConsole } from 'effect/testing';

import { countingReads } from '#tests/helpers/served-files.ts';
import { printedLines, serving } from '#tests/helpers/served-folders.ts';

/**
 * The size of a Track's sound of a quarter of an hour, 16 bits and two channels at 48 kHz.
 */
const LONG_SOUND = 170_000_000;

/**
 * Serves a folder with one Track, whose sound is long, and asks for it, counting
 * the bytes read from the disk since: its file and the answer, none of it read yet.
 */
const askedForLongSound = Effect.fnUntraced(function* (read: Ref.Ref<number>) {
  const fileSystem = yield* FileSystem.FileSystem;

  const folder = yield* temporaryDirectory({
    'tracks/long/sound.wav': '',
  });

  const file = `${folder}/tracks/long/sound.wav`;

  yield* fileSystem.truncate(file, LONG_SOUND);

  const { port } = yield* serving(folder).pipe(countingReads(read));
  const printed = yield* printedLines;
  const id = pipe(printed, Array.join('\n'), String.replace(/^Track (?<id>[\da-f]{64}) tracks\/long$/u, '$<id>'));

  yield* Ref.set(read, 0);

  return {
    file,
    response: yield* HttpClient.get(`http://127.0.0.1:${port}/tracks/${id}/sound.wav`),
  };
});

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('A sound of 170 MB that is served from a folder', (it) => {
  it.effect('is read from the disk only as it is taken', () => {
    return Effect.gen(function* () {
      const read = yield* Ref.make(0);
      const { response } = yield* askedForLongSound(read);
      const pull = yield* Stream.toPull(response.stream);
      const first = yield* pull;

      // Live clock: whatever the server reads without being asked for more it has read by then.
      yield* Duration.millis(200).pipe(Effect.sleep, TestClock.withLive);

      const taken = yield* Ref.get(read);

      assert.strictEqual(response.headers['content-length'], `${LONG_SOUND}`);
      assert.isAbove(first.length, 0);
      assert.isAbove(taken, 0);
      assert.isBelow(taken, LONG_SOUND / 10);
    });
  });

  it.effect('breaks off where its file changes meanwhile, and the log names the file', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const read = yield* Ref.make(0);
      const { file, response } = yield* askedForLongSound(read);

      yield* fileSystem.truncate(file, 1);

      const brokenOff = yield* response.stream.pipe(Stream.runDrain, Effect.flip);
      const logged = yield* Effect.map(TestConsole.logLines, printedText);

      assert.strictEqual(brokenOff.reason._tag, 'DecodeError');
      assert.include(logged, 'served_folder_unreadable');
      assert.include(logged, file);
    });
  });
});
