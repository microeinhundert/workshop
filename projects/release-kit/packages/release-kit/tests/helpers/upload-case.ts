import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, ByteSize, Effect, FileSystem, Path, Struct } from 'effect';

import type { UploadProgress } from '#src/shared/model/github-records.ts';
import { withGitHub } from '#tests/helpers/scripted-github.ts';
import { overServer, type SeenRequest, UPLOAD_NAME, UPLOAD_RELEASE } from '#tests/helpers/upload-server.ts';

/**
 * The bytes of a mebibyte.
 */
export const MEBIBYTE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

/**
 * More than the connection's buffers hold on either side, so that an upload no one reads stands still.
 */
export const BEYOND_BUFFERS = ByteSize.toNumberUnsafe(ByteSize.mebibytes(32));

/**
 * The digest of {@link smallFile}'s text, as `shasum -a 256` gives it.
 */
export const SMALL_DIGEST = 'sha256:db4b4d0d1cb480bf9aeea253771c00febe627f236765fa37d6a5614f079a3aa0';

/**
 * The requests of an upload that ends with its answer.
 */
export const UPLOADED = ['GET /repos/acme/widgets/releases/7', 'POST /upload?name=widgets-1.3.0.zip'];

/**
 * The requests of an upload whose asset is then deleted.
 */
export const DISCARDED = [...UPLOADED, 'DELETE /repos/acme/widgets/releases/assets/700'];

/**
 * A file of a size, all zeros, which takes no room on the disk.
 */
export const sparseFile = Effect.fnUntraced(function* (size: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    [UPLOAD_NAME]: '',
  });

  const file = path.join(root, UPLOAD_NAME);

  yield* fileSystem.truncate(file, size);

  return file;
});

/**
 * A file holding the seven bytes `tarball`.
 */
export const smallFile = Effect.gen(function* () {
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    [UPLOAD_NAME]: 'tarball',
  });

  return path.join(root, UPLOAD_NAME);
});

/**
 * Uploads a file to the case's release over the server at the address.
 */
export const uploadTo = (origin: string, file: string, onProgress?: (progress: UploadProgress) => Effect.Effect<void>) => {
  return withGitHub((gitHub) => {
    return gitHub.uploadAsset(
      UPLOAD_RELEASE,
      {
        file,
        name: UPLOAD_NAME,
      },
      onProgress,
    );
  }).pipe(overServer(origin));
};

/**
 * The requests a server saw, each as its method and path.
 */
export const requestsOf = (server: { readonly seen: Effect.Effect<readonly SeenRequest[]> }) => {
  return Effect.map(server.seen, Array.map(Struct.get('request')));
};
