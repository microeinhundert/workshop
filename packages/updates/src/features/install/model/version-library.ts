import { Array, Function, Option, pipe } from 'effect';

import { chooseToStart } from '#src/features/install/model/choose-version.ts';
import { isNewer } from '#src/features/install/model/pick-version.ts';
import { UpdateState } from '#src/features/install/model/update-state.ts';
import { EMPTY_HISTORY, isRefused, newlyRefused, type VersionHistory, withDamaged, withRefused, withTriesCounted, withTry, withWorking } from '#src/features/install/model/version-history.ts';
import type { InstalledVersion } from '#src/features/install/model/version-install.ts';
import type { VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * The room a newer Version lacks.
 */
type RoomLack = typeof UpdateState.cases.WaitingForRoom.Type;

/**
 * What an installation has, and what it does to have something newer. It is one value, so that an update that arrives
 * and the start that takes it never see half of each other.
 */
export interface VersionLibrary {
  /**
   * Whether there is a source to get something newer from.
   */
  readonly hasSource: boolean;
  readonly history: VersionHistory;
  /**
   * The installed Versions that fit.
   */
  readonly installed: readonly InstalledVersion[];
  /**
   * Whether the history is on the disk as it is here.
   */
  readonly isHistoryKept: boolean;
  /**
   * The room a newer Version waits for, none where it has enough.
   */
  readonly lack: Option.Option<RoomLack>;
  /**
   * The Versions whose start goes on, whose folders are in use.
   */
  readonly running: readonly VersionNumber[];
  /**
   * The Version that was refused since the last start, where another one is in use for it.
   */
  readonly setAside: Option.Option<VersionNumber>;
  /**
   * What an update that is underway does, none between two of them.
   */
  readonly step: Option.Option<UpdateState>;
  /**
   * The Version that came as an update and has not been started since.
   */
  readonly untaken: Option.Option<VersionNumber>;
}

/**
 * An installation that has nothing yet.
 */
export const emptyLibrary = (hasSource: boolean): VersionLibrary => {
  return {
    hasSource,
    history: EMPTY_HISTORY,
    installed: [],
    isHistoryKept: true,
    lack: Option.none(),
    running: [],
    setAside: Option.none(),
    step: Option.none(),
    untaken: Option.none(),
  };
};

/**
 * The installed Version that starts next, none while there is none.
 */
export const nextOf = ({ history, installed }: VersionLibrary) => {
  return chooseToStart(installed, history);
};

/**
 * Whether a library has a Version to go back to: its next one, where that one was not refused itself.
 */
const canGoBack = (library: VersionLibrary) => {
  return Option.exists(nextOf(library), ({ version }) => {
    return !isRefused(library.history, version);
  });
};

/**
 * The library once more is known of its Versions. One that is refused by that is set aside where another takes its
 * place.
 */
const withHistory = (library: VersionLibrary, history: VersionHistory): VersionLibrary => {
  const next: VersionLibrary = {
    ...library,
    history,
    untaken: Option.filter(library.untaken, (version) => {
      return !isRefused(history, version);
    }),
  };

  const refused = Array.last(newlyRefused(library.history, history));

  if (Option.isNone(refused) || !canGoBack(next)) {
    return next;
  }

  return {
    ...next,
    setAside: refused,
  };
};

/**
 * The library once the installed Versions are found. The tries that a closing or a crash of the app cut short are
 * counted with it.
 */
export const withInstalled = (library: VersionLibrary, installed: readonly InstalledVersion[]): VersionLibrary => {
  return withHistory(
    {
      ...library,
      installed,
    },
    withTriesCounted(library.history),
  );
};

/**
 * The library once an update has brought a Version, which starts next.
 */
export const withArrived = (library: VersionLibrary, arrived: InstalledVersion): VersionLibrary => {
  return {
    ...library,
    installed: Array.append(library.installed, arrived),
    lack: Option.none(),
    step: Option.none(),
    untaken: Option.some(arrived.version),
  };
};

/**
 * The library once a start of a Version has begun, which is in use from then on. What was set aside is told until
 * someone starts something again, and not only until the start that set it aside goes on with another Version.
 */
export const withBegun = (library: VersionLibrary, version: VersionNumber, isGoingBack: boolean): VersionLibrary => {
  const next: VersionLibrary = {
    ...library,
    setAside: Option.filter(library.setAside, Function.constant(isGoingBack)),
    untaken: Option.filter(library.untaken, (other) => {
      return other !== version;
    }),
  };

  return withHistory(next, withTry(library.history, version));
};

/**
 * The library once a Version works.
 */
export const withWorkingVersion = (library: VersionLibrary, version: VersionNumber): VersionLibrary => {
  return withHistory(library, withWorking(library.history, version));
};

/**
 * The library once the start of a Version has ended before it worked, for a fault of its own.
 */
export const withFailed = (library: VersionLibrary, version: VersionNumber): VersionLibrary => {
  return withHistory(library, withRefused(library.history, version));
};

/**
 * The library once a start has ended from outside before its Version worked. Its beginning was counted already.
 */
export const withoutOutcome = (library: VersionLibrary): VersionLibrary => {
  return withHistory(library, withTriesCounted(library.history));
};

/**
 * Whether the start of a Version goes on with another one: where that Version is refused and there is one that is not.
 */
export const goesBackFrom = (library: VersionLibrary, version: VersionNumber) => {
  return isRefused(library.history, version) && canGoBack(library);
};

/**
 * The library once the archive of a newer Version arrived damaged.
 */
export const withDamagedArchive = (library: VersionLibrary, sha256: string): VersionLibrary => {
  return withHistory(library, withDamaged(library.history, sha256));
};

/**
 * The library while a start of a Version goes on.
 */
export const withRunning = (library: VersionLibrary, version: VersionNumber): VersionLibrary => {
  return {
    ...library,
    running: Array.append(library.running, version),
  };
};

/**
 * The library once a start of a Version no longer goes on. Another start of the same Version may.
 */
export const withoutRunning = (library: VersionLibrary, version: VersionNumber): VersionLibrary => {
  const running = pipe(
    Array.findFirstIndex(library.running, (other) => {
      return other === version;
    }),
    Option.map((index) => {
      return Array.remove(library.running, index);
    }),
    Option.getOrElse(() => {
      return library.running;
    }),
  );

  return {
    ...library,
    running,
  };
};

/**
 * The Versions among those on the disk that nothing needs once one works: every older one, and every one that did not
 * start. The one that works is neither, and each whose start goes on stays too.
 */
export const outdatedIn = ({ history, running }: VersionLibrary, onDisk: readonly VersionNumber[], working: VersionNumber) => {
  const outdated = Array.filter(onDisk, (version) => {
    return isNewer(working, version) || isRefused(history, version);
  });

  return Array.difference(outdated, running);
};

/**
 * The library without some of its Versions.
 */
export const withoutVersions = (library: VersionLibrary, versions: readonly VersionNumber[]): VersionLibrary => {
  return {
    ...library,
    installed: Array.filter(library.installed, ({ version }) => {
      return !Array.contains(versions, version);
    }),
  };
};

/**
 * What the update of an installation shows while no newer Version arrives, where there is something to show: the one
 * that is ready, one that was set aside, or the room one waits for.
 */
const standingOf = ({ lack, setAside, untaken, ...library }: VersionLibrary) => {
  const next = chooseToStart(library.installed, library.history);

  const ready = Option.map(untaken, (version): UpdateState => {
    return UpdateState.cases.Ready.make({
      version,
    });
  });

  const aside = Option.zipWith(setAside, next, (version, { version: inUse }): UpdateState => {
    return UpdateState.cases.SetAside.make({
      inUse,
      version,
    });
  });

  return Option.firstSomeOf([ready, aside, lack]);
};

/**
 * What the update of an installation shows while no newer Version arrives.
 */
const restOf = (library: VersionLibrary): UpdateState => {
  return Option.getOrElse(standingOf(library), (): UpdateState => {
    if (library.hasSource) {
      return UpdateState.cases.Idle.make({});
    }

    return UpdateState.cases.Off.make({});
  });
};

/**
 * What the update of an installation shows. What there is to show while none arrives stays while a newer Version is
 * asked after.
 */
export const updateOf = (library: VersionLibrary): UpdateState => {
  const rest = restOf(library);

  return library.step.pipe(
    Option.filter((step) => {
      return !UpdateState.guards.Checking(step) || UpdateState.guards.Idle(rest);
    }),
    Option.getOrElse(Function.constant(rest)),
  );
};
