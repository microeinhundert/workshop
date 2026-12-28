import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Array, Cause, Effect, Exit, FiberSet, MutableRef, Option, type Predicate } from 'effect';

import type { AnnouncedShow } from '#src/features/announcement/model/announcements.ts';

/**
 * A Show whose Opening may be playing, by the ID of its announcement. Two Shows of one artist have the same.
 */
interface HeldShow {
  readonly id: AnnouncementId;
}

/**
 * The Shows that want an announcement: the one the Stage was asked for and has not answered yet, and those whose
 * Opening may be playing. The Stage plays one Show at a time, so there is more than one of these only where nobody
 * knows whether the Stage has begun the last.
 */
interface Shows {
  readonly asked: MutableRef.MutableRef<Option.Option<AnnouncementId>>;
  /**
   * Waits for no end of an Opening any more.
   */
  readonly forget: Effect.Effect<void>;
  readonly held: MutableRef.MutableRef<readonly HeldShow[]>;
  /**
   * Waits for the end of an Opening beside everything else.
   */
  readonly watch: (end: Effect.Effect<void>) => void;
}

/**
 * Whether the Stage has surely not begun the Show: it said so. Without an answer, or where who asked went away before
 * it, the Show may have begun.
 */
const isSurelyRefused = <Failure>(cause: Cause.Cause<Failure>, isRefused: Predicate.Predicate<Failure>): boolean => {
  return !Cause.hasInterrupts(cause) && Option.exists(Cause.findErrorOption(cause), isRefused);
};

/**
 * Holds the announcement of a Show until its Opening is over, beside those held already.
 */
const hold = ({ held, watch }: Shows, id: AnnouncementId, over: Effect.Effect<void>): void => {
  const show: HeldShow = {
    id,
  };

  const letGo = Effect.sync(() => {
    MutableRef.update(
      held,
      Array.filter((current) => {
        return current !== show;
      }),
    );
  });

  MutableRef.update(held, Array.append(show));
  watch(Effect.andThen(over, letGo));
};

/**
 * Lets go of every Show before, which have ended as another one began.
 */
export const endShows = ({ forget, held }: Shows) => {
  return Effect.andThen(
    forget,
    Effect.sync(() => {
      MutableRef.set(held, []);
    }),
  );
};

/**
 * No Show yet, whose ends are waited for in the scope.
 */
export const noShows = Effect.gen(function* () {
  const watchers = yield* FiberSet.make<void>();
  const run = yield* FiberSet.runtime(watchers)();

  const shows: Shows = {
    asked: MutableRef.make(Option.none()),
    forget: FiberSet.clear(watchers),
    held: MutableRef.make([]),
    // Unlike `FiberSet.run`, this does not break off who asks as the Launcher quits.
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
 * A Show that is asked for, and what is to be done once it may have begun.
 */
interface ExpectedShow<Failure> extends AnnouncedShow<Failure> {
  readonly onBegun: () => void;
}

/**
 * Asks the Stage for a Show that was expected. Its announcement is no longer wanted once the Stage has refused it, and
 * those before it are let go only where it has surely begun.
 */
export const beginShow = <Failure>(shows: Shows, id: AnnouncementId, { begin, isRefused, onBegun, over }: ExpectedShow<Failure>) => {
  const answered = Effect.sync(() => {
    MutableRef.set(shows.asked, Option.none());
  });

  /**
   * Holds the announcement where the Show may have begun. It stays asked for until it is held, since the Shows before
   * may take a while to be let go, in which the voice may come to it.
   */
  const settle = Effect.fnUntraced(function* (exit: Exit.Exit<void, Failure>) {
    if (Exit.isFailure(exit) && isSurelyRefused(exit.cause, isRefused)) {
      return;
    }

    if (Exit.isSuccess(exit)) {
      yield* endShows(shows);
    }

    hold(shows, id, over);
    onBegun();
  }, Effect.ensuring(answered));

  return Effect.onExit(begin(id), settle);
};

/**
 * Whether a Show wants this announcement.
 */
export const isWantedBy = ({ asked, held }: Shows, id: AnnouncementId): boolean => {
  const isHeld = Array.some(MutableRef.get(held), (show) => {
    return show.id === id;
  });

  return isHeld || Option.contains(MutableRef.get(asked), id);
};
