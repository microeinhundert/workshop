import { firstOf, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, MutableRef, Option, Record, String } from 'effect';

import { openVersionInstall } from '#src/features/install/lib/version-installer.ts';
import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import type { VersionInstall } from '#src/features/install/model/version-install.ts';
import { listVerifier } from '#src/features/version-list/lib/list-verifier.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';
import { VIEWER, type ViewerVersion } from '#tests/helpers/example-products.ts';
import { PLENTY, roomOf } from '#tests/helpers/install-platform.ts';
import { statesToEnd } from '#tests/helpers/install-states.ts';
import { type OfferingSource, offeringSource, versionOffer } from '#tests/helpers/offering-source.ts';
import { VIEWER_PLATFORM, VIEWER_PROTOCOL } from '#tests/helpers/packaged-viewer.ts';
import { signedAsIs } from '#tests/helpers/signed-as-is.ts';

/**
 * The name of the record of an installed viewer.
 */
export const VIEWER_RECORD = 'viewer.json';

/**
 * Reads a signed list of the viewer's Versions.
 */
const verifyList = listVerifier(VIEWER);

/**
 * An app of a test that installs the viewer: the folder it keeps it in, the source it downloads from, the room its disk
 * has and the failures it was told of.
 */
export interface TestApp extends Omit<OfferingSource, 'source'> {
  readonly failures: MutableRef.MutableRef<readonly InstallFailure[]>;
  readonly folder: string;
  readonly free: MutableRef.MutableRef<number>;
  readonly source: MutableRef.MutableRef<Option.Option<VersionSource>>;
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
  const trusted = yield* Effect.fromOption(MutableRef.get(source));
  const versions = yield* verifyList(new TextDecoder().decode(file), trusted);

  return yield* firstOf(versions);
});

/**
 * Signs the list on the server of an app's source again after a change to its one Version, as a source would that lists
 * what the signing refuses.
 */
export const listOtherwise = Effect.fnUntraced(function* (app: TestApp, change: Partial<ViewerVersion>) {
  const version = yield* describedIn(app);

  const text = yield* signedAsIs(VIEWER, app.keyFile, [
    {
      ...version,
      ...change,
    },
  ]);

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
    source: MutableRef.make(Option.some(source)),
  };

  return app;
});

/**
 * Opens an app for as long as the effect runs, which gets the viewer's installation. It takes the viewer for its
 * machine that speaks its protocol.
 */
export const opened = <Value, Failure, Requirements>({ failures, folder, free, source }: TestApp, use: (install: VersionInstall) => Effect.Effect<Value, Failure, Requirements>) => {
  const opening = openVersionInstall({
    folder,
    isFitting: ({ platform, protocol }) => {
      return platform === VIEWER_PLATFORM && protocol === VIEWER_PROTOCOL;
    },
    onFailed: (failure) => {
      return Effect.sync(() => {
        MutableRef.update(failures, Array.append(failure));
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
      const installed = yield* install.installed;

      return {
        installed,
        states,
      };
    }),
  );
};
