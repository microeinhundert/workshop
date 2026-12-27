import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { firstOf, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Layer, MutableRef, Option, Path, Record, Result, Schema, Stream, String } from 'effect';
import { SecureRandom, Signature } from 'effect/crypto';

import { createSigningKey, signRelease } from '#src/features/install/lib/release-signing.ts';
import { stageInstallLayerNoDeps } from '#src/features/install/lib/stage-installer.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { SignedReleaseList, type StageRelease, StageReleaseList } from '#src/features/install/model/stage-release.ts';
import { LauncherStageSource, StageSource } from '#src/features/install/model/stage-source.ts';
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
const decodeSource = Schema.decodeEffect(StageSource);

/**
 * Reads the file at the address of the list.
 */
const decodeSigned = Schema.decodeEffect(Schema.fromJsonString(SignedReleaseList));

/**
 * Reads the list it holds.
 */
const decodeList = Schema.decodeEffect(StageReleaseList);

/**
 * Writes the file at the address of the list.
 */
const encodeSigned = Schema.encodeEffect(Schema.fromJsonString(SignedReleaseList));

/**
 * Writes the list it holds.
 */
const encodeList = Schema.encodeEffect(StageReleaseList);

/**
 * Reads the bytes of a private key from its text.
 */
const decodeKey = Schema.decodeEffect(Schema.Uint8ArrayFromBase64);

/**
 * A Launcher of a test: its folder, the source it downloads from and the room its disk has.
 */
export interface TestLauncher {
  readonly folder: string;
  readonly free: MutableRef.MutableRef<number>;
  readonly keyFile: string;
  readonly server: StageServer;
  readonly source: MutableRef.MutableRef<Option.Option<StageSource>>;
}

/**
 * Offers releases on the launcher's server, in one list signed with the key of a file, the launcher's own where none
 * is named.
 */
export const offer = Effect.fnUntraced(function* ({ keyFile, server }: TestLauncher, stage: PackagedStage, otherKey?: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const list = yield* signRelease(otherKey ?? keyFile, {
    ...stage,
    address: Option.none(),
  });

  const archive = yield* fileSystem.readFile(stage.file);

  MutableRef.set(server.files, {
    '/list.json': new TextEncoder().encode(list),
    [`/${path.basename(stage.file)}`]: archive,
  });
});

/**
 * What the list on the launcher's server says of its one release.
 */
export const describedIn = Effect.fnUntraced(function* ({ server }: TestLauncher) {
  const file = yield* Effect.fromOption(Record.get(MutableRef.get(server.files), '/list.json'));
  const { list } = yield* decodeSigned(new TextDecoder().decode(file));
  const { releases } = yield* decodeList(list);

  return yield* firstOf(releases);
});

/**
 * Signs the list on the launcher's server again after a change to its one release, as a source would that lists what
 * `sign-release` refuses.
 */
export const listOtherwise = Effect.fnUntraced(function* (launcher: TestLauncher, change: Partial<StageRelease>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const signature = yield* Signature.Signature;
  const release = yield* describedIn(launcher);
  const keyText = yield* fileSystem.readFileString(launcher.keyFile);
  const keyBytes = yield* decodeKey(String.trim(keyText));
  const key = yield* Signature.privateKey(Signature.ed25519, keyBytes);

  const list = yield* encodeList({
    releases: [
      {
        ...release,
        ...change,
      },
    ],
  });

  const signed = yield* signature.sign(key, new TextEncoder().encode(list));

  const text = yield* encodeSigned({
    list,
    signature: signed,
  });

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
