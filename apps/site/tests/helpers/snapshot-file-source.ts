import { stubClient } from '@microeinhundert/test-kit/features/http/lib/http-client-stub.ts';
import { Array, Effect, Option } from 'effect';
import { Digest } from 'effect/crypto';

import { SnapshotFileSource } from '#src/features/snapshots/api/snapshot-file-source.ts';

/**
 * A snapshot file source whose HTTP client sends every request through the given `fetch` stub, built in the calling
 * test's scope.
 */
export const fileSourceOver = Effect.fnUntraced(function* (fetch: Parameters<typeof stubClient>[0]) {
  const client = yield* stubClient(fetch);

  return new SnapshotFileSource(client);
});

/**
 * The SHA-256 digest of some bytes, as lowercase hex, by the test's `Digest` service.
 */
export const sha256Hex = (bytes: Uint8Array) => {
  return Digest.Digest.use((digest) => {
    return digest.digestHex(Digest.sha256, bytes);
  });
};

/**
 * The start of a JPEG: its start of image marker and the opening of an EXIF block.
 */
const JPEG_START = [0xff, 0xd8, 0xff, 0xe1, 0x45, 0x78, 0x69, 0x66];

/**
 * Original file bytes of a known size: the start of a JPEG with an EXIF block and then every byte value in turn, so a
 * change to one byte changes the digest.
 */
export const originalBytes = (size: number) => {
  return Uint8Array.from(
    {
      length: size,
    },
    (_byte, index) => {
      return Option.getOrElse(Array.get(JPEG_START, index), () => {
        return index % 256;
      });
    },
  );
};
