import { LookupTable } from '@microeinhundert/effect-kit';
import { firstOf, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, MutableRef, Option, Record, String, Struct } from 'effect';
import { Url } from 'effect/http';

import { openVersionInstall } from '#src/features/install/lib/version-installer.ts';
import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import type { VersionInstall } from '#src/features/install/model/version-install.ts';
import { listSigner } from '#src/features/version-list/lib/list-signer.ts';
import { listVerifier } from '#src/features/version-list/lib/list-verifier.ts';
import { readSigningKey } from '#src/features/version-list/lib/signing-key.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';
import { VIEWER, type ViewerVersion } from '#tests/helpers/example-products.ts';
import { PLENTY, roomOf } from '#tests/helpers/install-platform.ts';
import { statesToEnd } from '#tests/helpers/install-states.ts';
import { type OfferingSource, offeringSource, versionOffer } from '#tests/helpers/offering-source.ts';
import { packagedViewer, VIEWER_PLATFORM, VIEWER_PROTOCOL } from '#tests/helpers/packaged-viewer.ts';
import { nextVersion } from '#tests/helpers/viewer-starts.ts';

/**
 * The name of the record of an installed viewer.
 */
export const VIEWER_RECORD = 'viewer.json';

/**
 * Reads a signed list of the viewer's Versions.
 */
const verifyList = listVerifier(VIEWER);

/**
 * Signs a list of the viewer's Versions.
 */
const signList = listSigner(VIEWER);

/**
 * An app of a test that installs the viewer: the folder it keeps it in, the source it downloads from, the room its disk
 * has, the failures it was told of, those of an update apart, and the Versions it was told are refused.
 */
export interface TestApp extends Omit<OfferingSource, 'source'> {
  readonly failures: MutableRef.MutableRef<readonly InstallFailure[]>;
  readonly folder: string;
  readonly free: MutableRef.MutableRef<number>;
  readonly refused: MutableRef.MutableRef<readonly VersionNumber[]>;
  readonly source: MutableRef.MutableRef<Option.Option<VersionSource>>;
  readonly updateFailures: MutableRef.MutableRef<readonly InstallFailure[]>;
}

/**
 * Offers a packaged viewer on the server of an app's source.
 */
export const offer = versionOffer(VIEWER);

/**
 * What the list on the server of an app's source says of its one Version.
 */
export const describedIn = Effect.fnUntraced(function* ({ server, source }: TestApp) {
  const file = yield* Effect.fromOption(Record.get(MutableRef.get(server.files), '/list.json'));
  const { publicKeys } = yield* Effect.fromOption(MutableRef.get(source));
  const { versions } = yield* verifyList(new TextDecoder().decode(file), publicKeys);

  return yield* firstOf(versions);
});

/**
 * Puts the next list of an app's source on its server after a change to its one Version, as a source would that lists
 * what the signing command refuses.
 */
export const listOtherwise = Effect.fnUntraced(function* (app: TestApp, change: Partial<ViewerVersion>) {
  const version = yield* describedIn(app);
  const key = yield* readSigningKey(app.keyFile);

  const text = yield* signList(key, {
    sequence: MutableRef.incrementAndGet(app.sequence),
    versions: [
      {
        ...version,
        ...change,
      },
    ],
  });

  MutableRef.update(app.server.files, Record.set('/list.json', new TextEncoder().encode(text)));
});

/**
 * Changes the bytes of the archives the server of an app's source offers, the list as it was signed.
 */
export const tamper = ({ server }: TestApp, change: (bytes: Uint8Array) => Uint8Array) => {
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
 * An app that has never been opened, whose source offers nothing yet.
 */
export const freshApp = Effect.gen(function* () {
  const { source, ...offering } = yield* offeringSource;

  const app: TestApp = {
    ...offering,
    failures: MutableRef.make<readonly InstallFailure[]>([]),
    folder: yield* temporaryDirectory(),
    free: MutableRef.make(PLENTY),
    refused: MutableRef.make<readonly VersionNumber[]>([]),
    source: MutableRef.make(Option.some(source)),
    updateFailures: MutableRef.make<readonly InstallFailure[]>([]),
  };

  return app;
});

/**
 * Moves the source of an app to an address where nobody serves anything, as a machine without a network finds it.
 */
export const unplug = Effect.fnUntraced(function* ({ source }: TestApp) {
  // Nothing listens on the first port of a machine.
  const nowhere = yield* Effect.fromResult(Url.fromString('http://127.0.0.1:1/list.json'));

  MutableRef.update(
    source,
    Option.map(
      Struct.assign({
        list: nowhere,
      }),
    ),
  );
});

/**
 * Opens an app for as long as the effect runs, which gets the viewer's installation. It takes the viewer for its
 * machine that speaks its protocol.
 */
export const opened = <Value, Failure, Requirements>({ failures, folder, free, refused, source, updateFailures }: TestApp, use: (install: VersionInstall) => Effect.Effect<Value, Failure, Requirements>) => {
  const toldOf = LookupTable.make({
    install: failures,
    update: updateFailures,
  });

  const opening = openVersionInstall({
    folder,
    isFitting: ({ platform, protocol }) => {
      return platform === VIEWER_PLATFORM && protocol === VIEWER_PROTOCOL;
    },
    onFailed: (failure, purpose) => {
      return Effect.sync(() => {
        MutableRef.update(toldOf.get(purpose), Array.append(failure));
      });
    },
    onRefused: (version) => {
      return Effect.sync(() => {
        MutableRef.update(refused, Array.append(version));
      });
    },
    product: VIEWER,
    recordFile: VIEWER_RECORD,
    source: MutableRef.get(source),
  });

  return Effect.flatMap(opening, use).pipe(Effect.scoped, Effect.provideService(FreeSpace, roomOf(free)));
};

/**
 * The states of an attempt that fails, and those of the next one, which begins on retry once the cause is mended.
 */
export const retriedAfter = <Failure, Requirements>(app: TestApp, mend: Effect.Effect<void, Failure, Requirements>) => {
  return opened(
    app,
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
 * Opens an app until its installation has come to an end: the states up to it, and the viewer that is installed.
 */
export const openedToEnd = (app: TestApp) => {
  return opened(
    app,
    Effect.fnUntraced(function* (install) {
      const states = yield* statesToEnd(install);
      const installed = yield* nextVersion(install);

      return {
        installed,
        states,
      };
    }),
  );
};

/**
 * An app with an installed viewer, whose source then offers a newer one. It is closed.
 */
export const offeredUpdate = Effect.gen(function* () {
  const app = yield* freshApp;
  const viewer = yield* packagedViewer();

  const newer = yield* packagedViewer({
    version: '1.1.0',
  });

  yield* offer(app, viewer);
  const { installed } = yield* openedToEnd(app);
  const first = yield* Effect.fromOption(installed);

  yield* offer(app, newer);
  MutableRef.set(app.server.asked, []);
  MutableRef.set(app.server.listings, 0);

  return {
    app,
    first,
    newer,
  };
});
