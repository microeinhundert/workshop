import { layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { packagedStage } from '@microeinhundert/perihelion-launcher-cli/testing';
import { exitedWith, printedBy, standInSpawner, structuredLogs, unspawnableSpawner } from '@microeinhundert/test-kit';
import { INSTALL_PLATFORM, statesToEnd, updatesToRest } from '@microeinhundert/updates/testing';
import { Effect, FileSystem, Layer, MutableRef, Option, Stream } from 'effect';
import { HttpClient } from 'effect/http';
import { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { freshLauncher, offer, offeredUpdate, opened } from '#tests/helpers/install-runs.ts';

/**
 * A spawner whose every program names a folder of the person's, and fails.
 */
const REFUSING_SPAWNER = standInSpawner(exitedWith(ChildProcessSpawner.ExitCode(1)), Stream.encodeText(Stream.make('tar: Failed to open a secret folder\n')));

/**
 * A launcher whose server offers a packaged Stage.
 */
const offeredLauncher = Effect.gen(function* () {
  const launcher = yield* freshLauncher;
  const stage = yield* packagedStage();

  yield* offer(launcher, stage);

  return launcher;
});

/**
 * The line a failed attempt leaves in the log.
 */
const lineOf = (failure: string, reason: string) => {
  return {
    annotations: {
      failure,
      reason,
    },
    message: 'stage_install_failed',
  };
};

// A test console per case, so each reads only what its own run
// logged; the clock is the real one, for the server's sake.
layer(Layer.mergeAll(INSTALL_PLATFORM, structuredLogs, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('The log of a failed installation', (it) => {
  it.effect('names a failure that says everything itself', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;

      MutableRef.set(launcher.source, Option.none());
      const { logLines } = yield* printedBy(opened(launcher, statesToEnd));

      deepStrictEqual(logLines, [lineOf('SourceUnknown', 'none')]);
    });
  });

  it.effect('tells a newer Stage that fails to arrive apart from an installation', () => {
    return Effect.gen(function* () {
      const { launcher } = yield* offeredUpdate;

      MutableRef.set(launcher.server.files, {});
      const { logLines } = yield* printedBy(opened(launcher, updatesToRest));

      deepStrictEqual(logLines, [
        {
          ...lineOf('SourceUnreachable', 'The source answered 404.'),
          message: 'stage_update_failed',
        },
      ]);
    });
  });

  it.effect('says in words what the Launcher found wrong itself', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const { logLines } = yield* printedBy(opened(launcher, statesToEnd));

      deepStrictEqual(logLines, [lineOf('SourceUnreachable', 'The source answered 404.')]);
    });
  });

  it.effect('names the kind alone of an error that is not the Launcher’s own', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);
      yield* fileSystem.chmod(launcher.folder, 0o500);
      const { logLines } = yield* printedBy(opened(launcher, statesToEnd));

      yield* fileSystem.chmod(launcher.folder, 0o700);

      deepStrictEqual(logLines, [
        {
          annotations: {
            reason: 'PermissionDenied',
          },
          message: 'accepted_list_not_kept',
        },
        lineOf('LibraryUnusable', 'PermissionDenied'),
      ]);
    });
  });

  it.effect('names the kind alone of a list that cannot be read', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;

      MutableRef.set(launcher.server.files, {
        '/list.json': new TextEncoder().encode('<html></html>'),
      });
      const { logLines } = yield* printedBy(opened(launcher, statesToEnd));

      deepStrictEqual(logLines, [lineOf('VersionListUntrusted', 'SchemaError')]);
    });
  });

  it.effect('says nothing of what the program printed that refused the archive', () => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;
      const opening = Effect.provideService(opened(launcher, statesToEnd), ChildProcessSpawner.ChildProcessSpawner, REFUSING_SPAWNER);
      const { logLines } = yield* printedBy(opening);

      deepStrictEqual(logLines, [lineOf('ArchiveDamaged', 'UnpackingRefused')]);
    });
  });

  it.effect('names why the program that unpacks did not run to its end', () => {
    return Effect.gen(function* () {
      const launcher = yield* offeredLauncher;
      const opening = Effect.provideService(opened(launcher, statesToEnd), ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner);
      const { logLines } = yield* printedBy(opening);

      deepStrictEqual(logLines, [lineOf('LibraryUnusable', 'ProcessNotStarted')]);
    });
  });

  it.effect.each([
    {
      crash: new TypeError('a secret'),
      reason: 'TypeError',
    },
    {
      crash: 'a secret',
      reason: 'unknown',
    },
  ])('names the kind alone of a crash: $reason', ({ crash, reason }) => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;

      const crashing = HttpClient.make(() => {
        return Effect.die(crash);
      });

      const { logLines } = yield* printedBy(Effect.provideService(opened(launcher, statesToEnd), HttpClient.HttpClient, crashing));

      deepStrictEqual(logLines, [lineOf('LibraryUnusable', reason)]);
    });
  });
});
