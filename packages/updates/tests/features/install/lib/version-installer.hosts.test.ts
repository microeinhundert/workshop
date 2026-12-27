import { layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, MutableRef, Option, String } from 'effect';
import { Url } from 'effect/http';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { listSigner } from '#src/features/version-list/lib/list-signer.ts';
import { VIEWER } from '#tests/helpers/example-products.ts';
import { INSTALL_PLATFORM } from '#tests/helpers/install-platform.ts';
import { freshApp, opened, retriedAfter } from '#tests/helpers/install-runs.ts';
import { failureOf, failureTag, statesToEnd } from '#tests/helpers/install-states.ts';
import { packagedViewer } from '#tests/helpers/packaged-viewer.ts';
import { type ArchiveManner, FIRST_PART, versionServer } from '#tests/helpers/version-server.ts';

/**
 * Signs a list that names one packaged viewer.
 */
const signViewer = listSigner(VIEWER);

/**
 * The path the archive is published at, on the host that sends each request for it on.
 */
const PUBLISHED_PATH = '/releases/download/viewer-v1.0.0/viewer-1.0.0.tar.gz';

/**
 * The path of the archive in the storage with a signature of its own, in the two spellings of a space that a release
 * download of GitHub mixes. The storage knows the path by these letters alone.
 */
const signedPath = (signature: string) => {
  return `/asset?se=2026-12-27T07%3A30%3A49Z&rscd=attachment%3B+filename%3Dviewer.tar.gz&sig=${signature}%2Bw%3D&response-content-disposition=attachment%3B%20filename%3Dviewer.tar.gz`;
};

/**
 * An app whose list lies on one host and names an archive on another, which sends each request on to a storage. `sign`
 * has it send them to a newly signed address, after which the storage takes no earlier one.
 */
const publishedApart = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const app = yield* freshApp;
  const host = yield* versionServer;
  const storage = yield* versionServer;
  const viewer = yield* packagedViewer();
  const archive = yield* fileSystem.readFile(viewer.file);
  const address = yield* Effect.fromResult(Url.fromString(`http://localhost:${host.address.port}${PUBLISHED_PATH}`));

  const list = yield* signViewer(app.keyFile, viewer, {
    address: Option.some(address),
    file: viewer.file,
  });

  /**
   * Moves the archive to an address with another signature.
   */
  const sign = (signature: string) => {
    const path = signedPath(signature);

    MutableRef.set(host.moved, {
      [PUBLISHED_PATH]: String.concat(storage.address.origin, path),
    });
    MutableRef.set(storage.files, {
      [path]: archive,
    });
  };

  MutableRef.set(app.server.files, {
    '/list.json': new TextEncoder().encode(list),
  });
  sign('first');

  return {
    app,
    host,
    sign,
    storage,
    viewer,
  };
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Installing from a list and an archive on different hosts', (it) => {
  it.effect('follows the archive’s host to its storage and installs the Version', () => {
    return Effect.gen(function* () {
      const { app, host, storage, viewer } = yield* publishedApart;
      const states = yield* opened(app, statesToEnd);

      assertSome(
        Array.last(states),
        InstallState.cases.Installed.make({
          version: viewer.version,
        }),
      );
      deepStrictEqual(MutableRef.get(host.asked), [Option.none()]);
      deepStrictEqual(MutableRef.get(storage.asked), [Option.none()]);
    });
  });

  it.effect.each<{
    readonly manner: ArchiveManner;
  }>([{ manner: 'breaks' }, { manner: 'ends' }])('goes on from where the storage $manner early, at the newly signed address the archive’s host sends it to', ({ manner }) => {
    return Effect.gen(function* () {
      const { app, host, sign, storage } = yield* publishedApart;

      MutableRef.set(storage.manner, manner);

      const { failed, retried } = yield* retriedAfter(
        app,
        Effect.sync(() => {
          MutableRef.set(storage.manner, 'serves');
          sign('second');
        }),
      );

      assertSome(failureTag(failed), 'SourceUnreachable');
      assertNone(failureOf(retried));
      deepStrictEqual(MutableRef.get(host.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
      deepStrictEqual(MutableRef.get(storage.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
    });
  });
});
