import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Cause, Effect, Exit, FiberHandle, Function, MutableRef, Option } from 'effect';

import type { AnnouncedShow } from '#src/features/announcement/model/announcements.ts';

/**
 * The Shows that want an announcement, each by the ID of its own: the one the Stage was asked for and has not answered
 * yet, and the last one that has begun, until its Opening is over.
 */
interface Shows {
  readonly asked: MutableRef.MutableRef<Option.Option<AnnouncementId>>;
  readonly begun: MutableRef.MutableRef<Option.Option<AnnouncementId>>;
  /**
   * Waits for the end of an Opening beside everything else, and no longer for the one before.
   */
  readonly watch: (end: Effect.Effect<void>) => void;
}

/**
 * Whether a Show may have begun: also where who asked for it went away before the Stage had answered.
 */
const hasBegun = <Failure>(exit: Exit.Exit<void, Failure>): boolean => {
  return Exit.match(exit, {
    onFailure: Cause.hasInterrupts,
    onSuccess: Function.constTrue,
  });
};

/**
 * Holds the announcement of a Show that has begun until its Opening is over. The Show before has ended with it.
 */
const hold = ({ begun, watch }: Shows, id: AnnouncementId, over: Effect.Effect<void>): void => {
  const letGo = Effect.sync(() => {
    MutableRef.set(begun, Option.none());
  });

  MutableRef.set(begun, Option.some(id));
  // This no longer waits for the end of the Show before, which would let go of this one.
  watch(Effect.andThen(over, letGo));
};

/**
 * No Show yet, whose ends are waited for in the scope.
 */
export const noShows = Effect.gen(function* () {
  const handle = yield* FiberHandle.make<void>();
  const run = yield* FiberHandle.runtime(handle)();

  const shows: Shows = {
    asked: MutableRef.make(Option.none()),
    begun: MutableRef.make(Option.none()),
    // Unlike `FiberHandle.run`, this does not break off who asks as the Launcher quits.
    watch: (end) => {
      run(end);
    },
  };

  return shows;
});

/**
 * Notes that a Show with this announcement is about to be asked for.
 */
export const expectShow = ({ asked }: Shows, id: AnnouncementId): void => {
  MutableRef.set(asked, Option.some(id));
};

/**
 * A Show that is asked for, and what is to be done once it has begun.
 */
interface ExpectedShow<Failure> extends AnnouncedShow<Failure> {
  readonly onBegun: () => void;
}

/**
 * Asks the Stage for a Show that was expected. Its announcement is no longer wanted once the Stage has refused it.
 */
export const beginShow = <Failure>(shows: Shows, id: AnnouncementId, { begin, onBegun, over }: ExpectedShow<Failure>) => {
  return Effect.onExit(begin(id), (exit) => {
    return Effect.sync(() => {
      MutableRef.set(shows.asked, Option.none());

      if (hasBegun(exit)) {
        hold(shows, id, over);
        onBegun();
      }
    });
  });
};

/**
 * Whether a Show wants this announcement.
 */
export const isWantedBy = ({ asked, begun }: Shows, id: AnnouncementId): boolean => {
  return Option.contains(MutableRef.get(asked), id) || Option.contains(MutableRef.get(begun), id);
};
