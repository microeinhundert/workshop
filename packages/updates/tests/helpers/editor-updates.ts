import { inRealTime, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, MutableRef, Option, Path, Predicate, Record, Stream, String, Struct } from 'effect';

import { openAppUpdate } from '#src/features/app-update/lib/app-updater.ts';
import type { AppOpening } from '#src/features/app-update/model/app-start.ts';
import type { ApplicationsFolders, RunningApp } from '#src/features/app-update/model/app-update-settings.ts';
import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import type { AppUpdate } from '#src/features/app-update/model/app-update.ts';
import { failureReason } from '#src/features/install/model/failure-reason.ts';
import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import { Platform, VersionNumber } from '#src/features/version-list/model/version.ts';
import { type AppFacts, AppManifest } from '#src/shared/api/app-manifest.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';
import { FreeSpace } from '#src/shared/api/free-space.ts';
import { bundledManifest } from '#tests/helpers/bundled-manifest.ts';
import { EDITOR } from '#tests/helpers/example-products.ts';
import { PLENTY, roomOf } from '#tests/helpers/install-platform.ts';
import { macAppOffer, type OfferedApp } from '#tests/helpers/mac-app-offer.ts';
import { listOffer, type OfferingSource, offeringSource, versionOffer } from '#tests/helpers/offering-source.ts';
import { withUnusedHandOver } from '#tests/helpers/unused-hand-over.ts';
import { WHOLE_SEAL } from '#tests/helpers/whole-seal.ts';

/**
 * The number of the editor that runs.
 */
export const RUNNING = VersionNumber.make('1.4.0');

/**
 * The number of the newer editor most tests offer.
 */
export const NEWER_EDITOR = VersionNumber.make('1.5.0');

/**
 * What the Mac an editor runs on is like, and how it is looked at, all of which a test may change between two
 * openings.
 */
interface EditorMac {
  /**
   * The room its disk has.
   */
  readonly free: MutableRef.MutableRef<number>;
  /**
   * How the Mac reads what an app says of itself.
   */
  readonly manifest: MutableRef.MutableRef<AppManifest['Service']>;
  /**
   * How the Mac looks at seals.
   */
  readonly seal: MutableRef.MutableRef<AppSeal['Service']>;
  readonly source: MutableRef.MutableRef<Option.Option<VersionSource>>;
}

/**
 * An editor of a test that keeps itself current: where it runs, the folder its newer Versions are kept in, and the
 * failures it was told of.
 */
export interface TestEditor extends EditorMac, Omit<OfferingSource, 'source'> {
  readonly app: RunningApp;
  /**
   * The folders it may move to, none where a test says nothing of them.
   */
  readonly applications: Option.Option<ApplicationsFolders>;
  /**
   * The words it was opened with.
   */
  readonly args: readonly string[];
  readonly failures: MutableRef.MutableRef<readonly InstallFailure[]>;
  readonly folder: string;
  /**
   * What the last list of its source names.
   */
  readonly listed: MutableRef.MutableRef<readonly MacAppVersion[]>;
  /**
   * What the start of the editor gave.
   */
  readonly opening: MutableRef.MutableRef<AppOpening>;
  /**
   * How often it was asked to quit. It goes on, since only the test that opened it ends it.
   */
  readonly quits: MutableRef.MutableRef<number>;
}

/**
 * What the start of an editor gives that no change concerns.
 */
const PLAIN_OPENING: AppOpening = {
  failure: Option.none(),
  hasToConfirm: false,
  setAside: Option.none(),
};

/**
 * An editor that runs from a folder of its own, has never looked for a newer one, and whose source offers nothing yet.
 */
export const freshEditor = Effect.gen(function* () {
  const path = yield* Path.Path;
  const { source, ...offering } = yield* offeringSource;

  const applications = yield* temporaryDirectory({
    [EDITOR.executable]: '#!/bin/sh\n',
  });

  const manifest = yield* bundledManifest;

  const editor: TestEditor = {
    ...offering,
    app: {
      bundle: Option.some(path.join(applications, EDITOR.bundle)),
      platform: Platform.make('darwin-arm64'),
      system: '15.7.2',
      version: RUNNING,
    },
    applications: Option.none(),
    args: [],
    failures: MutableRef.make<readonly InstallFailure[]>([]),
    folder: yield* temporaryDirectory(),
    free: MutableRef.make(PLENTY),
    listed: MutableRef.make<readonly MacAppVersion[]>([]),
    manifest: MutableRef.make(manifest),
    opening: MutableRef.make(PLAIN_OPENING),
    quits: MutableRef.make(0),
    seal: MutableRef.make(WHOLE_SEAL),
    source: MutableRef.make(Option.some(source)),
  };

  return editor;
});

/**
 * Offers an editor in an archive of its own on the server of a source.
 */
export const offerPackaged = versionOffer(EDITOR);

/**
 * Offers a stand-in for a packaged editor on the server of a source.
 */
const offerStandIn = macAppOffer(EDITOR);

/**
 * Serves a list of editors at a source.
 */
const listEditors = listOffer(EDITOR);

/**
 * Offers a stand-in for a packaged editor at the source of an editor that runs: version 1.5.0 for its machine, but for
 * what a test says otherwise. It says of itself what its list says of it, again but for what a test has it say. The
 * list goes on naming the others that were offered before, as a list does whose owner takes none back, though their
 * archives are gone.
 */
export const offerEditor = Effect.fnUntraced(function* (editor: TestEditor, others: Partial<OfferedApp> = {}, stated: Partial<AppFacts> = {}) {
  const { app, listed } = editor;

  const offered: OfferedApp = {
    platform: app.platform,
    version: NEWER_EDITOR,
    ...others,
  };

  const beside = Array.filter(MutableRef.get(listed), ({ version }) => {
    return version !== offered.version;
  });

  const version = yield* offerStandIn(editor, offered, {
    beside,
    stated,
  });

  MutableRef.set(listed, [version, ...beside]);
});

/**
 * Takes every editor back that a source has offered, as its owner does with one that turns out broken: the next list
 * names none.
 */
export const takeEditorsBack = Effect.fnUntraced(function* (editor: TestEditor) {
  yield* listEditors(editor, []);
  MutableRef.set(editor.listed, []);
});

/**
 * Changes a byte in the middle of the archives an editor's source offers, whose size stays.
 */
export const spoil = ({ server }: TestEditor) => {
  MutableRef.update(
    server.files,
    Record.map((bytes, name) => {
      if (String.endsWith(name, '.json')) {
        return bytes;
      }

      const middle = Math.floor(bytes.length / 2);

      return bytes.map((byte, index) => {
        if (index !== middle) {
          return byte;
        }

        return 255 - byte;
      });
    }),
  );
};

/**
 * How the Mac of an editor looks at seals, which a test may change while the editor runs.
 */
const sealOf = ({ seal }: TestEditor) => {
  return AppSeal.of({
    check: (app) => {
      return MutableRef.get(seal).check(app);
    },
    codeHashOf: (app) => {
      return MutableRef.get(seal).codeHashOf(app);
    },
  });
};

/**
 * Lets an editor run for as long as the effect does, which gets the update of itself.
 */
export const whileRunning = <Value, Failure, Requirements>(editor: TestEditor, use: (update: AppUpdate) => Effect.Effect<Value, Failure, Requirements>) => {
  const update = openAppUpdate({
    app: editor.app,
    applications: editor.applications,
    args: editor.args,
    folder: editor.folder,
    onFailed: (failure) => {
      return Effect.sync(() => {
        MutableRef.update(editor.failures, Array.append(failure));
      });
    },
    opening: MutableRef.get(editor.opening),
    product: EDITOR,
    quit: Effect.sync(() => {
      MutableRef.increment(editor.quits);
    }),
    source: MutableRef.get(editor.source),
  });

  return Effect.flatMap(update, use).pipe(Effect.scoped, Effect.provideService(FreeSpace, roomOf(editor.free)), Effect.provideService(AppManifest, MutableRef.get(editor.manifest)), Effect.provideService(AppSeal, sealOf(editor)), withUnusedHandOver);
};

/**
 * The states of the update of an editor up to the first of this kind, the last one that.
 */
export const statesTo = (kind: AppUpdateState['_tag']) => {
  return ({ changes }: AppUpdate) => {
    return changes.pipe(Stream.takeUntil(Predicate.isTagged(kind)), Stream.runCollect, inRealTime(`the update of the editor up to ${kind}`));
  };
};

/**
 * The states of the update of an editor until this Version of it is ready.
 */
export const statesToVersion = (version: VersionNumber) => {
  return ({ changes }: AppUpdate) => {
    return changes.pipe(
      Stream.takeUntil((state) => {
        return AppUpdateState.guards.Ready(state) && state.version === version;
      }),
      Stream.runCollect,
      inRealTime(`the update of the editor to ${version}`),
    );
  };
};

/**
 * The states of the update of an editor from when it looks for one until it rests again without one.
 */
export const statesOfLook = ({ changes }: AppUpdate) => {
  return changes.pipe(Stream.dropWhile(AppUpdateState.guards.Idle), Stream.takeUntil(AppUpdateState.guards.Idle), Stream.runCollect, inRealTime('the look for a newer editor'));
};

/**
 * The state of the update of an editor now.
 */
export const stateNow = ({ changes }: AppUpdate) => {
  return Stream.runHead(changes);
};

/**
 * The kinds of some states, each once where it repeats.
 */
export const stateKindsOf = (states: readonly AppUpdateState[]) => {
  return Array.dedupeAdjacent(Array.map(states, Struct.get('_tag')));
};

/**
 * The kinds of the failures an editor was told of.
 */
export const failuresOf = ({ failures }: TestEditor) => {
  return Array.map(MutableRef.get(failures), Struct.get('_tag'));
};

/**
 * Why each update of an editor failed, in the words of a log.
 */
export const reasonsOf = ({ failures }: TestEditor) => {
  return Array.map(MutableRef.get(failures), failureReason);
};

/**
 * The numbers of the editors that are kept beside the one that runs, none where there never was one.
 */
export const keptEditors = Effect.fnUntraced(function* ({ folder }: TestEditor) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const versions = path.join(folder, 'versions');
  const isThere = yield* fileSystem.exists(versions);

  if (!isThere) {
    return Array.empty<string>();
  }

  return yield* fileSystem.readDirectory(versions);
});

/**
 * An editor that has fetched the {@link NEWER_EDITOR} its source offers. It is closed.
 */
export const readyEditor = Effect.gen(function* () {
  const editor = yield* freshEditor;

  yield* offerEditor(editor);
  yield* whileRunning(editor, statesTo('Ready'));
  MutableRef.set(editor.server.asked, []);

  return editor;
});
