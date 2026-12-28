import { Duration, Effect, Function, Match, Option, Schedule } from 'effect';

import { appsAt, putBack, takeOut } from '#src/features/app-update/api/bundle-moves.ts';
import { type BegunHandOver, claimRecord, dropRecord, findHandOver, type HandOverPlaces } from '#src/features/app-update/api/hand-over-record.ts';
import { finishHandOver } from '#src/features/app-update/lib/hand-over.ts';
import { RefusalNotKept } from '#src/features/app-update/model/app-update-failures.ts';
import type { RunningApp } from '#src/features/app-update/model/app-update-settings.ts';
import { HandOverMeans } from '#src/features/app-update/model/hand-over-means.ts';
import { type HandOverRepair, nextRepair } from '#src/features/app-update/model/hand-over-repair.ts';
import { type HandOverStage, isMoving } from '#src/features/app-update/model/hand-over-stage.ts';
import { keepHistory, readHistory } from '#src/features/install/api/kept-history.ts';
import { removeVersions } from '#src/features/install/api/library-clearing.ts';
import { LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import { withRefused } from '#src/features/install/model/version-history.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';
import { AppManifest } from '#src/shared/api/app-manifest.ts';

/**
 * The steps after which a start looks again at what is left of a change. The others end the look.
 */
export type PassingRepair = Exclude<HandOverRepair, 'give-way' | 'try'>;

/**
 * How long a start waits between two looks at a record that is being worked on.
 */
const LOOK_PAUSE = Duration.millis(200);

/**
 * The change that has begun, once nothing moves its apps any more. A script does so in a moment: one that still seems
 * to after the wait was ended in the middle of it, and one whose record is older than a script ever works is not waited
 * for.
 */
export const awaitMoved = Effect.fn('awaitMoved')(function* () {
  const { overdue, settling } = yield* HandOverMeans;

  return yield* findHandOver().pipe(
    Effect.repeat({
      schedule: Schedule.spaced(LOOK_PAUSE),
      times: Math.ceil(Duration.toMillis(settling) / Duration.toMillis(LOOK_PAUSE)),
      while: Option.exists(({ age, stage }: BegunHandOver) => {
        return isMoving(stage) && Duration.isLessThan(age, overdue);
      }),
    }),
  );
});

/**
 * Whether the app in the place is of another build than the one that runs. Of two builds only one can be the newer one
 * of the change, which is all that is asked. An app that says nothing readable of itself counts as the one that runs.
 */
const isOtherBuild = Effect.fnUntraced(function* (place: string, running: VersionNumber, newer: VersionNumber) {
  const appManifest = yield* AppManifest;

  return yield* appManifest.read(place).pipe(
    Effect.map(({ version }) => {
      return Option.exists(version, (stated) => {
        return (stated === newer) !== (running === newer);
      });
    }),
    Effect.catchTag(['ManifestBroken', 'ManifestUnread'], Function.constant(Effect.succeed(false))),
  );
});

/**
 * An app that was opened, by the path it was opened from.
 */
interface OpenedApp extends Pick<RunningApp, 'version'> {
  readonly bundle: string;
}

/**
 * The next step for a change that was found by an app which was opened.
 */
export const repairFor = Effect.fn('repairFor')(function* (opened: OpenedApp, { age, stage, version }: BegunHandOver, places: HandOverPlaces) {
  const { overdue } = yield* HandOverMeans;
  const apps = yield* appsAt(places);
  const isOther = yield* isOtherBuild(places.bundle, opened.version, version);
  const runsInPlace = apps.hasPlace && opened.bundle === places.bundle;

  return nextRepair({
    ...apps,
    isOther: isOther && runsInPlace,
    isOverdue: Duration.isGreaterThanOrEqualTo(age, overdue),
    runsInPlace,
    stage,
  });
});

/**
 * Notes that a newer app did not work or could not be moved, and removes it, so that it is never fetched again. The
 * record stays where that could not be written down, for the next start to do it.
 */
const refuse = Effect.fnUntraced(function* (version: VersionNumber) {
  const history = yield* readHistory();
  const isKept = yield* keepHistory(withRefused(history, version));

  yield* removeVersions([version]);

  if (!isKept) {
    return yield* LibraryUnusable.make({
      cause: RefusalNotKept.make({}),
    });
  }

  yield* dropRecord();
});

/**
 * Takes one step of a repair.
 */
export const takeStep = (repair: PassingRepair, { stage, version }: BegunHandOver, places: HandOverPlaces) => {
  /**
   * Has the record go on to another stage. One that is gone meanwhile is looked for again.
   */
  const name = (next: HandOverStage) => {
    return () => {
      return Effect.asVoid(claimRecord(stage, next));
    };
  };

  return Match.value(repair).pipe(
    Match.when('drop', dropRecord),
    Match.when('finish', finishHandOver),
    Match.when('name-changing', name('changing')),
    Match.when('name-refused', name('refused')),
    Match.when('name-trial', name('trial')),
    Match.when('put-back', () => {
      return putBack(places);
    }),
    Match.when('refuse', () => {
      return refuse(version);
    }),
    Match.when('take-out', () => {
      return takeOut(places);
    }),
    Match.exhaustive,
  );
};
