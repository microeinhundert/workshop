import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { firstOf, temporaryDirectory } from '@microeinhundert/test-kit';
import { listVerifier, VersionSource } from '@microeinhundert/updates';
import { createSigningKey, listSigner, signedAsIs } from '@microeinhundert/updates/testing';
import { Array, Effect, FileSystem, Layer, MutableRef, Option, Path, Record, Result, Schema, Stream, String } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { stageInstallLayerNoDeps } from '#src/features/install/lib/stage-installer.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { LauncherStageSource } from '#src/features/install/model/launcher-stage-source.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { STAGE, type StageVersion } from '#src/features/install/model/stage-version.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';
import type { PackagedStage } from '#tests/helpers/packaged-stage.ts';
import { type StageServer, stageServer } from '#tests/helpers/stage-server.ts';

/**
 * Room for any Stage of a test.
 */
const PLENTY = 1_000_000_000_000;

/**
 * The platform of the tests: Node's own services, with keys and signatures.
 */
export const INSTALL_PLATFORM = Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici, Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto)));

/**
 * Reads the source a Launcher is built with.
 */
const decodeSource = Schema.decodeEffect(VersionSource);

/**
 * Reads a signed list of the Stage's Versions.
 */
const verifyList = listVerifier(STAGE);

/**
 * Signs a list that names one packaged Stage, as `sign-stage-version` does.
 */
export const signStageVersion = listSigner(STAGE);

/**
 * A Launcher of a test: its folder, the source it downloads from and the room its disk has.
 */
export interface TestLauncher {
  readonly folder: string;
  readonly free: MutableRef.MutableRef<number>;
  readonly keyFile: string;
  readonly server: StageServer;
  readonly source: MutableRef.MutableRef<Option.Option<VersionSource>>;
}

/**
 * Offers a Version on the launcher's server, in one list signed with the key of a file, the launcher's own where none
 * is named.
 */
export const offer = Effect.fnUntraced(function* ({ keyFile, server }: TestLauncher, stage: PackagedStage, otherKey?: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const list = yield* signStageVersion(otherKey ?? keyFile, stage, {
    address: Option.none(),
    file: stage.file,
  });

  const archive = yield* fileSystem.readFile(stage.file);

  MutableRef.set(server.files, {
    '/list.json': new TextEncoder().encode(list),
    [`/${path.basename(stage.file)}`]: archive,
  });
});

/**
 * What the list on the launcher's server says of its one Version.
 */
export const describedIn = Effect.fnUntraced(function* ({ server, source }: TestLauncher) {
  const file = yield* Effect.fromOption(Record.get(MutableRef.get(server.files), '/list.json'));
  const trusted = yield* Effect.fromOption(MutableRef.get(source));
  const versions = yield* verifyList(new TextDecoder().decode(file), trusted);

  return yield* firstOf(versions);
});

/**
 * Signs the list on the launcher's server again after a change to its one Version, as a source would that lists what
 * `sign-stage-version` refuses.
 */
export const listOtherwise = Effect.fnUntraced(function* (launcher: TestLauncher, change: Partial<StageVersion>) {
  const version = yield* describedIn(launcher);

  const text = yield* signedAsIs(STAGE, launcher.keyFile, [
    {
      ...version,
      ...change,
    },
  ]);

  MutableRef.update(launcher.server.files, Record.set('/list.json', new TextEncoder().encode(text)));
});

/**
 * Changes the bytes of the archives the launcher's server offers, the list as it was signed.
 */
export const tamper = ({ server }: TestLauncher, change: (bytes: Uint8Array) => Uint8Array) => {
  MutableRef.update(
    server.files,
    Record.map((bytes, name) => {
      if (String.endsWith(name, '.json')) {
        return bytes;
      }

      return change(bytes);
    }),
  );
};

/**
 * A launcher that has never been opened, whose server offers nothing yet.
 */
export const freshLauncher = Effect.gen(function* () {
  const path = yield* Path.Path;
  const server = yield* stageServer;
  const folder = yield* temporaryDirectory();
  const keyFolder = yield* temporaryDirectory();
  const keyFile = path.join(keyFolder, 'private-key');
  const publicKey = yield* createSigningKey(keyFile);

  const source = yield* decodeSource({
    list: server.address.href,
    publicKey,
  });

  const launcher: TestLauncher = {
    folder,
    free: MutableRef.make(PLENTY),
    keyFile,
    server,
    source: MutableRef.make(Option.some(source)),
  };

  return launcher;
});

/**
 * Opens a launcher for as long as the effect runs, which gets the Stage's installation.
 */
export const opened = <Value, Failure, Requirements>({ folder, free, source }: TestLauncher, use: (install: StageInstall['Service']) => Effect.Effect<Value, Failure, Requirements>) => {
  const space = Layer.succeed(
    FreeSpace,
    FreeSpace.of({
      bytesAt: () => {
        return Effect.sync(() => {
          return MutableRef.get(free);
        });
      },
    }),
  );

  const launcherLayer = stageInstallLayerNoDeps.pipe(Layer.provide([space, Layer.succeed(LauncherFolder, folder), Layer.succeed(LauncherStageSource, MutableRef.get(source))]));

  return Effect.flatMap(StageInstall, use).pipe(provideBuilt(launcherLayer));
};

/**
 * Whether an installation has come to its end, for now or for good.
 */
const isSettled = InstallState.isAnyOf(['Failed', 'Installed']);

/**
 * The states of an installation up to its end, the last one the end.
 */
export const statesToEnd = ({ changes }: StageInstall['Service']) => {
  return Stream.runCollect(Stream.takeUntil(changes, isSettled));
};

/**
 * The kinds of some states, each once where it repeats.
 */
export const kindsOf = (states: readonly InstallState[]) => {
  return Array.dedupeAdjacent(
    Array.map(states, ({ _tag }) => {
      return _tag;
    }),
  );
};

/**
 * The failure an installation ended with, none where it did not fail.
 */
export const failureOf = (states: readonly InstallState[]) => {
  return Array.last(states).pipe(
    Option.filter(InstallState.guards.Failed),
    Option.map(({ failure }) => {
      return failure;
    }),
  );
};

/**
 * The tag of the failure an installation ended with, none where it did not fail.
 */
export const failureTag = (states: readonly InstallState[]) => {
  return Option.map(failureOf(states), ({ _tag }) => {
    return _tag;
  });
};

/**
 * How many bytes had arrived at each report of a download.
 */
export const receivedOf = (states: readonly InstallState[]) => {
  return Array.filterMap(states, (state) => {
    if (InstallState.guards.Downloading(state)) {
      return Result.succeed(state.received);
    }

    return Result.failVoid;
  });
};

/**
 * The states of an attempt that fails, and those of the next one, which begins on retry once the cause is mended.
 */
export const retriedAfter = <Failure, Requirements>(launcher: TestLauncher, mend: Effect.Effect<void, Failure, Requirements>) => {
  return opened(
    launcher,
    Effect.fnUntraced(function* (install) {
      const failed = yield* statesToEnd(install);

      yield* mend;
      yield* install.retry;
      const retried = yield* statesToEnd(install);

      return {
        failed,
        retried,
      };
    }),
  );
};

/**
 * Opens a launcher until its installation has come to an end: the states up to it, and the Stage that is installed.
 */
export const openedToEnd = (launcher: TestLauncher) => {
  return opened(
    launcher,
    Effect.fnUntraced(function* (install) {
      const states = yield* statesToEnd(install);
      const installed = yield* install.installed;

      return {
        installed,
        states,
      };
    }),
  );
};
