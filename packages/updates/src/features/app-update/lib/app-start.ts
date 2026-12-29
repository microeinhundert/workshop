import { Effect, Function, Match, Option, Ref } from 'effect';

import { clearCopy } from '#src/features/app-update/api/app-copy.ts';
import { findPlaceFault } from '#src/features/app-update/api/app-place.ts';
import { isWithin, plainPath } from '#src/features/app-update/api/bundle-moves.ts';
import { type BegunHandOver, findHandOver, handOverPlaces } from '#src/features/app-update/api/hand-over-record.ts';
import { startReopening } from '#src/features/app-update/api/hand-over-start.ts';
import { awaitMoved, type PassingRepair, repairFor, takeStep } from '#src/features/app-update/lib/hand-over-repairs.ts';
import { beginHandOver } from '#src/features/app-update/lib/hand-over.ts';
import { keepOnly, recallStaged } from '#src/features/app-update/lib/staged-version.ts';
import { storedApp } from '#src/features/app-update/lib/stored-app.ts';
import { isStillListed, listedNow, logTakenBack } from '#src/features/app-update/lib/taken-back.ts';
import { type AppOpening, AppStart } from '#src/features/app-update/model/app-start.ts';
import type { AppUpdateSettings } from '#src/features/app-update/model/app-update-settings.ts';
import type { SetAsideReason } from '#src/features/app-update/model/app-update-state.ts';
import type { HandOverStage } from '#src/features/app-update/model/hand-over-stage.ts';
import type { StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { orUnusable } from '#src/features/install/api/library-folders.ts';
import { attempted } from '#src/features/install/lib/fetch-attempt.ts';
import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';

/**
 * What a start is told of the app, as its update is.
 */
export type AppStartSettings = Pick<AppUpdateSettings, 'app' | 'folder' | 'product' | 'source'>;

/**
 * An app that starts, with the path it was opened from.
 */
interface StartingApp extends AppStartSettings {
  readonly bundle: string;
}

/**
 * What a start has learned of a change so far, from one step of it to the next.
 */
interface SettledSoFar {
  /**
   * Where the app belongs, as the last record it found said, none where it has found none.
   */
  readonly place: Option.Option<string>;
  readonly setAside: AppOpening['setAside'];
}

/**
 * What a start knows before it has found anything.
 */
const NOTHING_SETTLED: SettledSoFar = {
  place: Option.none(),
  setAside: Option.none(),
};

/**
 * Has the app open, with what is to be said of its start.
 */
const openWith = (opening: Partial<AppOpening> = {}) => {
  return AppStart.Open({
    failure: Option.none(),
    hasToConfirm: false,
    setAside: Option.none(),
    ...opening,
  });
};

/**
 * Has the app in the place opened once this one has quit.
 */
const giveWay = (place: string) => {
  return Effect.as(startReopening(place), AppStart.Leave());
};

/**
 * The kept newer Version where nothing says that it was taken back. One that was is removed. The list the app accepted
 * last holds where the source gives none to trust, so no network ever keeps an app from opening or from changing over.
 */
const stillOffered = Effect.fnUntraced(function* (stored: StoredProduct<MacAppVersion>, kept: MacAppVersion, listed: Option.Option<readonly MacAppVersion[]>) {
  if (Option.isNone(listed) || isStillListed(kept, listed.value)) {
    return Option.some(kept);
  }

  yield* logTakenBack(kept);
  yield* keepOnly(stored, Option.none());

  return Option.none<MacAppVersion>();
});

/**
 * The kept newer Version that can take the place of the app that starts, none where there is none or it cannot. The
 * source is asked only where there is one.
 */
const keptNewer = Effect.fnUntraced(function* ({ app, bundle, folder, product, source }: StartingApp) {
  const fault = yield* findPlaceFault(bundle, folder);

  if (Option.isNone(source) || Option.isSome(fault)) {
    return Option.none<MacAppVersion>();
  }

  const stored = yield* storedApp(product);
  const kept = yield* recallStaged(stored, app);

  return yield* Option.match(kept, {
    onNone: Function.constant(Effect.succeedNone),
    onSome: (version) => {
      return Effect.flatMap(listedNow(product, source.value), (listed) => {
        return stillOffered(stored, version, listed);
      });
    },
  });
});

/**
 * Has a kept newer Version take the place of the app that starts, where there is one and it can. What a move that was
 * cut short has left goes first, wherever the app lies: the one that was to move is still where it cannot be replaced.
 */
const changeOver = Effect.fnUntraced(function* (starting: StartingApp) {
  yield* clearCopy();
  const newer = yield* keptNewer(starting);

  if (Option.isNone(newer)) {
    return openWith();
  }

  yield* beginHandOver(starting.product, {
    bundle: starting.bundle,
    version: newer.value.version,
  });

  return AppStart.Leave();
});

/**
 * What an app does once nothing is left of a change. One that was opened from where the old one waits has the one in
 * the place opened. One that has found a change begins none of its own, so that a change which fails each time never
 * keeps the app from opening.
 */
const startSettled = Effect.fnUntraced(function* (starting: StartingApp, { place, setAside }: SettledSoFar) {
  const isOwnCopy = yield* isWithin(starting.bundle, starting.folder);

  if (isOwnCopy && Option.isSome(place)) {
    return yield* giveWay(place.value);
  }

  if (isOwnCopy || Option.isSome(place)) {
    return openWith({
      setAside,
    });
  }

  return yield* changeOver(starting);
});

/**
 * Why the newer app is out of the way where a change ended at this stage.
 */
const reasonOf = (stage: HandOverStage): SetAsideReason => {
  if (stage !== 'unmoved') {
    return 'failed';
  }

  return stage;
};

/**
 * What a start knows once it has taken a step of a change.
 */
const settledBy = (repair: PassingRepair, { app }: StartingApp, { bundle, stage, version }: BegunHandOver) => {
  return (known: SettledSoFar): SettledSoFar => {
    const place = Option.some(bundle);

    if (repair !== 'refuse') {
      return {
        ...known,
        place,
      };
    }

    return {
      place,
      setAside: Option.some({
        inUse: app.version,
        reason: reasonOf(stage),
        version,
      }),
    };
  };
};

/**
 * Takes the next step of a change that has begun, and says what the app is to do where that is known then.
 */
const goOnWith = Effect.fnUntraced(function* (starting: StartingApp, settled: Ref.Ref<SettledSoFar>, begun: BegunHandOver) {
  const { app, bundle, product } = starting;
  const places = yield* handOverPlaces(product.bundle, begun);

  const opened = {
    bundle,
    version: app.version,
  };

  const repair = yield* repairFor(opened, begun, places);

  return yield* Match.value(repair).pipe(
    Match.when('give-way', () => {
      return Effect.asSome(giveWay(places.bundle));
    }),
    Match.when('try', () => {
      return Effect.succeedSome(
        openWith({
          hasToConfirm: true,
        }),
      );
    }),
    Match.orElse((step) => {
      return takeStep(step, begun, places).pipe(Effect.andThen(Ref.update(settled, settledBy(step, starting, begun))), Effect.as(Option.none<AppStart>()));
    }),
  );
});

/**
 * Looks at what is left of a change once and does the next thing about it, and says what the app is to do where that is
 * known then. Only the first look waits for a script that moves the apps: after it there is none.
 */
const settleOnce = Effect.fnUntraced(function* (starting: StartingApp, settled: Ref.Ref<SettledSoFar>) {
  const known = yield* Ref.get(settled);
  const look = Option.isNone(known.place) ? awaitMoved : findHandOver;
  const found = yield* look();

  if (Option.isNone(found)) {
    return yield* Effect.asSome(startSettled(starting, known));
  }

  return yield* goOnWith(starting, settled, found.value);
});

/**
 * Whether it is known what the app is to do.
 */
const isKnown = (start: Option.Option<AppStart>): start is Option.Some<AppStart> => {
  return Option.isSome(start);
};

/**
 * Finds out what an app that lies at a path is to do as it starts.
 */
const startFrom = Effect.fnUntraced(function* (settings: AppStartSettings, opened: string) {
  const bundle = yield* plainPath(opened);
  const folder = yield* plainPath(settings.folder);
  const settled = yield* Ref.make(NOTHING_SETTLED);

  const starting: StartingApp = {
    ...settings,
    bundle,
    folder,
  };

  const { value } = yield* settleOnce(starting, settled).pipe(
    Effect.repeat({
      until: isKnown,
    }),
    Effect.provideService(LibraryFolder, folder),
  );

  return value;
}, orUnusable);

/**
 * Has the app open whatever was wrong with its update, which `openAppUpdate` tells it of.
 */
const openAnyway = (failure: InstallFailure) => {
  return Effect.succeed(
    openWith({
      failure: Option.some(failure),
    }),
  );
};

/**
 * What an app of macOS is to do as it starts, once it knows that no other process of it runs and before it opens a
 * window: open, or quit for another one to open in its place. It is here that a newer Version which an earlier opening
 * left ready takes the place of the app unless it was taken back since, that a change which was cut short is put right,
 * and that a newer Version which did not work or could not be put in place is noted, so that it never comes again.
 *
 * It never fails, since an app opens whatever is wrong with its update. A program that lies in no app of its own opens.
 * The HTTP client it runs with must not follow redirects by itself, as with `openAppUpdate`.
 */
export const startApp = Effect.fn('startApp')(function* (settings: AppStartSettings) {
  const { bundle } = settings.app;

  if (Option.isNone(bundle)) {
    return openWith();
  }

  return yield* startFrom(settings, bundle.value).pipe(attempted(Function.constant(Effect.void), 'update'), Effect.catch(openAnyway));
});
