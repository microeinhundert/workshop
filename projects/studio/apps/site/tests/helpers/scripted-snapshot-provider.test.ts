import { assert, it } from '@effect/vitest';
import type { SnapshotDownloadTarget } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import { answerAlways, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Option, Stream } from 'effect';

import { scriptedSnapshotFiles } from '#tests/helpers/scripted-snapshot-provider.ts';

/**
 * A target the scripted source is asked for; its content is never read.
 */
const TARGET: SnapshotDownloadTarget = {
  url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Photo_1.jpg',
  variant: 'original',
};

it.effect('reads the file the scripted download delivers when the read is not scripted', () => {
  return Effect.gen(function* () {
    const { snapshotFile, snapshotRead } = scriptedSnapshotFiles();

    answerAlways(snapshotFile, () => {
      return Effect.succeed({
        body: Stream.make(Uint8Array.of(1, 2, 3)),
        mediaType: 'image/jpeg',
        size: Option.some(3),
      });
    });

    const read = yield* snapshotRead.run(TARGET, 10);

    assert.deepStrictEqual(read.data, Uint8Array.of(1, 2, 3));
    assert.strictEqual(read.mediaType, 'image/jpeg');
    assert.lengthOf(recordedCalls(snapshotRead), 1);
  });
});

it.effect('answers a read a test scripts, whatever the download delivers', () => {
  return Effect.gen(function* () {
    const { snapshotRead } = scriptedSnapshotFiles();

    answerAlways(snapshotRead, () => {
      return Effect.succeed({
        data: Uint8Array.of(7),
        mediaType: 'image/png',
      });
    });

    const read = yield* snapshotRead.run(TARGET, 10);

    assert.deepStrictEqual(read.data, Uint8Array.of(7));
  });
});
