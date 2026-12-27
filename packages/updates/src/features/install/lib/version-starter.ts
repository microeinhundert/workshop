import { LookupTable } from '@microeinhundert/effect-kit';
import { Effect, Exit, Function, MutableRef, Option, Predicate, Queue, SubscriptionRef, Tuple } from 'effect';

import { changeLibrary, type Installation } from '#src/features/install/lib/installation.ts';
import type { InstalledVersion, VersionStarter, VersionTrial } from '#src/features/install/model/version-install.ts';
import { goesBackFrom, nextOf, type VersionLibrary, withBegun, withFailed, withoutOutcome, withoutRunning, withRunning, withWorkingVersion } from '#src/features/install/model/version-library.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * What has been said of a start: nothing yet, that it began, that it ended for a fault of the Version, or that the
 * Version works.
 */
type TrialStage = 'begun' | 'failed' | 'waiting' | 'working';

/**
 * A start as it goes on.
 */
interface OngoingTrial {
  /**
   * Whether another Version was refused in the same run before this one was started.
   */
  readonly isGoingBack: boolean;
  readonly stage: MutableRef.MutableRef<TrialStage>;
  readonly version: InstalledVersion;
}

/**
 * Takes the Version that is next for a start, so that nobody removes its folder from then on. It is a defect to have
 * none: a starter is only given once there is one, and an installation never comes to have none again.
 */
const takeNext = Effect.fnUntraced(function* ({ library }: Installation) {
  const next = yield* SubscriptionRef.modify(library, (current) => {
    const version = nextOf(current);

    return Option.match(version, {
      onNone: () => {
        return Tuple.make(version, current);
      },
      onSome: (taken) => {
        return Tuple.make(version, withRunning(current, taken.version));
      },
    });
  });

  return yield* Effect.orDie(Effect.fromOption(next));
});

/**
 * Hears that a start has begun.
 */
const hearBegun = Effect.fnUntraced(function* (installation: Installation, { isGoingBack, stage, version }: OngoingTrial) {
  if (MutableRef.get(stage) === 'waiting') {
    MutableRef.set(stage, 'begun');
    yield* changeLibrary(installation, (library) => {
      return withBegun(library, version.version, isGoingBack);
    });
  }
}, Effect.uninterruptible);

/**
 * Hears that the Version works.
 */
const hearWorking = Effect.fnUntraced(function* (installation: Installation, { stage, version }: OngoingTrial) {
  if (MutableRef.get(stage) !== 'working') {
    MutableRef.set(stage, 'working');
    yield* changeLibrary(installation, (library) => {
      return withWorkingVersion(library, version.version);
    });
    yield* Queue.offer(installation.worked, version.version);
  }
}, Effect.uninterruptible);

/**
 * Hears that the start ended for a fault of the Version. One that has worked in this start is not at fault.
 */
const hearFailed = ({ stage }: OngoingTrial) => {
  return Effect.sync(() => {
    if (MutableRef.get(stage) !== 'working') {
      MutableRef.set(stage, 'failed');
    }
  });
};

/**
 * What whoever starts a Version is given of it.
 */
const trialOf = (installation: Installation, ongoing: OngoingTrial): VersionTrial => {
  return {
    ...ongoing.version,
    begun: hearBegun(installation, ongoing),
    failed: hearFailed(ongoing),
    working: hearWorking(installation, ongoing),
  };
};

/**
 * What the end of a start says of its Version, by what was said of the start.
 */
const ENDINGS = LookupTable.make<TrialStage, (library: VersionLibrary, version: VersionNumber) => VersionLibrary>({
  begun: withoutOutcome,
  failed: withFailed,
  waiting: Function.identity,
  working: Function.identity,
});

/**
 * Settles what a start that has ended says of its Version, and says whether the run goes on with another one: only
 * where the Version was refused for a fault of its own, since whoever ended a start from outside wants none.
 */
const settle = Effect.fnUntraced(function* (installation: Installation, { stage, version: { version } }: OngoingTrial) {
  const reached = MutableRef.get(stage);

  const library = yield* changeLibrary(installation, (current) => {
    return ENDINGS.get(reached)(withoutRunning(current, version), version);
  });

  return reached === 'failed' && goesBackFrom(library, version);
});

/**
 * Whether a start was cut short from here or crashed, after which nothing is started.
 */
const isCutShort: Predicate.Predicate<Exit.Exit<unknown, unknown>> = Predicate.or(Exit.hasInterrupts, Exit.hasDies);

/**
 * Runs the start of the next Version, and of the one after it for as long as each is refused.
 */
const runNext = <Value, Failure, Requirements>(installation: Installation, start: (trial: VersionTrial) => Effect.Effect<Value, Failure, Requirements>, isGoingBack: boolean): Effect.Effect<Value, Failure, Requirements> => {
  return Effect.uninterruptibleMask((restore) => {
    return Effect.gen(function* () {
      const ongoing: OngoingTrial = {
        isGoingBack,
        stage: MutableRef.make<TrialStage>('waiting'),
        version: yield* takeNext(installation),
      };

      const starting = Effect.suspend(() => {
        return start(trialOf(installation, ongoing));
      });

      const exit = yield* Effect.exit(restore(starting));
      const goesBack = yield* settle(installation, ongoing);

      if (goesBack && !isCutShort(exit)) {
        return yield* restore(runNext(installation, start, true));
      }

      return yield* exit;
    });
  });
};

/**
 * What starts the installed Version that is next, none while there is none. Which one that is, is settled as the start
 * runs.
 */
export const starterOf = (installation: Installation) => {
  return Effect.map(SubscriptionRef.get(installation.library), (library) => {
    return Option.map(nextOf(library), (): VersionStarter => {
      return {
        run: (start) => {
          return runNext(installation, start, false);
        },
      };
    });
  });
};
