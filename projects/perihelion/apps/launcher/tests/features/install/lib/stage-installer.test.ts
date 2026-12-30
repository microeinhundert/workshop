import { assert, layer } from '@effect/vitest';
import { assertNone, assertSome, deepStrictEqual } from '@effect/vitest/utils';
import { packagedStage } from '@microeinhundert/perihelion-launcher-cli/testing';
import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { InstallState, Platform, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { failureTag, INSTALL_PLATFORM, kindsOf, nextVersion, statesToEnd, updatesToReady } from '@microeinhundert/updates/testing';
import { Array, Effect, FileSystem, MutableRef, Option, Path, pipe, String, Struct } from 'effect';
import { HttpClient } from 'effect/http';

import { THIS_PLATFORM } from '#src/features/install/api/this-platform.ts';
import { freshLauncher, offer, offeredUpdate, opened, openedToEnd } from '#tests/helpers/install-runs.ts';

/**
 * The record of an installed Stage as a Launcher wrote it, letter by letter. The Stages
 * on people's machines have it, so this text never follows a change of the code.
 */
const WRITTEN_RECORD =
  '{"archive":"stage-1.4.0.tar.gz","platform":"darwin-arm64","sha256":"b8de378fbe353c9adea32128e88c200a501acbcb4105295298fe067b9f212b39","size":333577,"unpackedSize":695102,"version":"1.4.0","apiVersion":10,"executable":"Stage.app/Contents/MacOS/Stage"}';

/**
 * The same record of a Stage that this Launcher can drive on the machine the test runs on.
 */
const FITTING_RECORD = pipe(WRITTEN_RECORD, String.replace('"darwin-arm64"', `"${THIS_PLATFORM}"`), String.replace('"apiVersion":10', `"apiVersion":${STAGE_API_VERSION}`));

layer(INSTALL_PLATFORM, {
  excludeTestServices: true,
})('Installing the Stage', (it) => {
  it.effect('downloads, checks and unpacks the Stage on the first opening', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);

      const { installed, states } = yield* openedToEnd(launcher);

      deepStrictEqual(kindsOf(states), ['Checking', 'Downloading', 'Unpacking', 'Installed']);
      assertSome(
        Array.last(states),
        InstallState.cases.Installed.make({
          version: stage.version,
        }),
      );
      assertSome(Option.map(installed, Struct.get('version')), stage.version);
    });
  });

  it.effect('leaves neither the archive nor the unpacking folder behind', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);
      yield* opened(launcher, statesToEnd);
      const left = yield* fileSystem.readDirectory(path.join(launcher.folder, 'stage'));

      assert.sameMembers(left, ['accepted-list.json', 'versions']);
    });
  });

  it.effect('gets a newer Stage beside the installed one, and starts it from then on', () => {
    return Effect.gen(function* () {
      const { launcher, newer, stage } = yield* offeredUpdate;

      const { after, before, updates } = yield* opened(
        launcher,
        Effect.fnUntraced(function* (install) {
          yield* statesToEnd(install);
          const installed = yield* nextVersion(install);
          const states = yield* updatesToReady(install);

          return {
            after: yield* nextVersion(install),
            before: installed,
            updates: states,
          };
        }),
      );

      assertSome(Option.map(before, Struct.get('version')), stage.version);
      assertSome(
        Array.last(updates),
        UpdateState.cases.Ready.make({
          version: newer.version,
        }),
      );
      assertSome(Option.map(after, Struct.get('version')), newer.version);
    });
  });

  it.effect('finds the Stage on a later opening without the network', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage();

      yield* offer(launcher, stage);
      yield* opened(launcher, statesToEnd);
      MutableRef.set(launcher.source, Option.none());

      const { installed, states } = yield* openedToEnd(launcher);

      assertSome(
        Array.last(states),
        InstallState.cases.Installed.make({
          version: stage.version,
        }),
      );
      assertSome(Option.map(installed, Struct.get('version')), stage.version);
      assert.strictEqual(MutableRef.get(launcher.server.asked).length, 1);
    });
  });

  it.effect('finds a Stage that an earlier Launcher installed', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const launcher = yield* freshLauncher;
      const place = path.join(launcher.folder, 'stage', 'versions', '1.4.0');
      const executable = path.join(place, 'content', 'Stage.app', 'Contents', 'MacOS', 'Stage');

      yield* fileSystem.makeDirectory(path.dirname(executable), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(executable, '#!/bin/sh\n');
      yield* fileSystem.writeFileString(path.join(place, 'release.json'), FITTING_RECORD);

      const { installed } = yield* openedToEnd(launcher);

      assertSome(installed, {
        executable,
        version: VersionNumber.make('1.4.0'),
      });
      assert.lengthOf(MutableRef.get(launcher.server.asked), 0);
    });
  });

  it.effect('says that it knows no source, and asks the network for nothing', () => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const httpClient = yield* HttpClient.HttpClient;
      const asked = MutableRef.make(0);

      const counted = HttpClient.tapRequest(httpClient, () => {
        return Effect.sync(() => {
          MutableRef.increment(asked);
        });
      });

      MutableRef.set(launcher.source, Option.none());

      const { installed, states } = yield* openedToEnd(launcher).pipe(Effect.provideService(HttpClient.HttpClient, counted));

      assert.strictEqual(MutableRef.get(asked), 0);
      assertSome(failureTag(states), 'SourceUnknown');
      assertNone(installed);
    });
  });

  it.effect.each([
    {
      platform: Platform.make('plan9-mips'),
    },
    {
      apiVersion: STAGE_API_VERSION + 1,
    },
  ])('finds no Version that fits among those for %j', (answers) => {
    return Effect.gen(function* () {
      const launcher = yield* freshLauncher;
      const stage = yield* packagedStage(answers);

      yield* offer(launcher, stage);
      const states = yield* opened(launcher, statesToEnd);

      assertSome(failureTag(states), 'VersionMissing');
      deepStrictEqual(MutableRef.get(launcher.server.asked), []);
    });
  });
});
