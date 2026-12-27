import { layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { Array, Effect, FileSystem, MutableRef, Option, String } from 'effect';
import { Url } from 'effect/http';

import { signRelease } from '#src/features/install/lib/release-signing.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { failureOf, failureTag, freshLauncher, INSTALL_PLATFORM, opened, retriedAfter, statesToEnd } from '#tests/helpers/install-runs.ts';
import { packagedStage } from '#tests/helpers/packaged-stage.ts';
import { type ArchiveManner, FIRST_PART, stageServer } from '#tests/helpers/stage-server.ts';

/**
 * The path the archive is published at, on the host that sends each request for it on.
 */
const PUBLISHED_PATH = '/releases/download/stage-v1.0.0/stage-1.0.0.tar.gz';

/**
 * The path of the archive in the storage with a signature of its own, in the two spellings of a space that a release
 * download of GitHub mixes. The storage knows the path by these letters alone.
 */
const signedPath = (signature: string) => {
  return `/asset?se=2026-12-27T07%3A30%3A49Z&rscd=attachment%3B+filename%3Dstage.tar.gz&sig=${signature}%2Bw%3D&response-content-disposition=attachment%3B%20filename%3Dstage.tar.gz`;
};

/**
 * A launcher whose list lies on one host and names an archive on another, which sends each request on to a storage.
 * `sign` has it send them to a newly signed address, after which the storage takes no earlier one.
 */
const publishedApart = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const launcher = yield* freshLauncher;
  const releases = yield* stageServer;
  const storage = yield* stageServer;
  const stage = yield* packagedStage();
  const archive = yield* fileSystem.readFile(stage.file);
  const address = yield* Effect.fromResult(Url.fromString(`http://localhost:${releases.address.port}${PUBLISHED_PATH}`));

  const list = yield* signRelease(launcher.keyFile, {
    ...stage,
    address: Option.some(address),
  });

  /**
   * Moves the archive to an address with another signature.
   */
  const sign = (signature: string) => {
    const path = signedPath(signature);

    MutableRef.set(releases.moved, {
      [PUBLISHED_PATH]: String.concat(storage.address.origin, path),
    });
    MutableRef.set(storage.files, {
      [path]: archive,
    });
  };

  MutableRef.set(launcher.server.files, {
    '/list.json': new TextEncoder().encode(list),
  });
  sign('first');

  return {
    launcher,
    releases,
    sign,
    stage,
    storage,
  };
});

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Installing from a list and an archive on different hosts', (it) => {
  it.effect('follows the archive’s host to its storage and installs the Stage', () => {
    return Effect.gen(function* () {
      const { launcher, releases, stage, storage } = yield* publishedApart;
      const states = yield* opened(launcher, statesToEnd);

      assertSome(
        Array.last(states),
        InstallState.cases.Installed.make({
          version: stage.version,
        }),
      );
      deepStrictEqual(MutableRef.get(releases.asked), [Option.none()]);
      deepStrictEqual(MutableRef.get(storage.asked), [Option.none()]);
    });
  });

  it.effect.each<{
    readonly manner: ArchiveManner;
  }>([{ manner: 'breaks' }, { manner: 'ends' }])('goes on from where the storage $manner early, at the newly signed address the archive’s host sends it to', ({ manner }) => {
    return Effect.gen(function* () {
      const { launcher, releases, sign, storage } = yield* publishedApart;

      MutableRef.set(storage.manner, manner);

      const { failed, retried } = yield* retriedAfter(
        launcher,
        Effect.sync(() => {
          MutableRef.set(storage.manner, 'serves');
          sign('second');
        }),
      );

      assertSome(failureTag(failed), 'SourceUnreachable');
      assertNone(failureOf(retried));
      deepStrictEqual(MutableRef.get(releases.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
      deepStrictEqual(MutableRef.get(storage.asked), [Option.none(), Option.some(`bytes=${FIRST_PART}-`)]);
    });
  });
});
