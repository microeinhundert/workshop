import { thrownText } from '@microeinhundert/effect-kit';
import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Context, Effect, Fiber, FiberMap, FileSystem, Layer, Option, Path, pipe, Record, Semaphore } from 'effect';
import { Digest } from 'effect/crypto';

import { serveAnnouncements } from '#src/features/announcement/api/announcement-server.ts';
import { readKept } from '#src/features/announcement/api/kept-announcements.ts';
import { beginShow, endShows, expectShow, isWantedBy, noShows } from '#src/features/announcement/lib/begun-shows.ts';
import { bring, idOf, logFailure, servedFor } from '#src/features/announcement/lib/made-announcements.ts';
import { type TellVoice, voiceTeller } from '#src/features/announcement/lib/voice-telling.ts';
import type { AnnouncedArtist } from '#src/features/announcement/model/announced-artist.ts';
import type { AnnouncementNotKept } from '#src/features/announcement/model/announcement-failures.ts';
import { type AnnouncementPart, type AnnouncementWords, announcementWords, type MadeAnnouncement, unsaidName } from '#src/features/announcement/model/announcement.ts';
import { type AnnouncedShow, Announcements } from '#src/features/announcement/model/announcements.ts';
import { AnnouncerVoice } from '#src/features/announcement/model/announcer-voice.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * The variable that tells the Stage on which port of the loopback address the announcements are.
 */
const PORT_VARIABLE = 'PERIHELION_ANNOUNCEMENTS_PORT';

/**
 * What the announcements are made and kept with.
 */
type AnnouncementServices = AnnouncerVoice | Digest.Digest | FileSystem.FileSystem | LauncherFolder | Path.Path;

/**
 * Finds a part of an announcement: where it is being made, once it is, and otherwise at once. Where its welcome is
 * longer than the Stage is given, both parts are those of the generic words.
 */
const findIn = (making: FiberMap.FiberMap<AnnouncementId, MadeAnnouncement>) => {
  return Effect.fnUntraced(
    function* (id: AnnouncementId, part: AnnouncementPart) {
      const running = yield* FiberMap.get(making, id);

      if (Option.isSome(running)) {
        yield* Fiber.await(running.value);
      }

      // The generic words, where the welcome that was asked for came out too long.
      const served = yield* servedFor(id);

      return yield* readKept(served, part);
    },
    Effect.catchTag('AnnouncementNotKept', (failure: AnnouncementNotKept) => {
      return Effect.as(logFailure(failure), Option.none<Uint8Array>());
    }),
  );
};

/**
 * Serves the announcements, and says in the log where that is not possible: gives what tells the Stage of it.
 */
const servedTo = Effect.fnUntraced(
  function* (find: Parameters<typeof serveAnnouncements>[0]) {
    const port = yield* serveAnnouncements(find);

    return Record.singleton(PORT_VARIABLE, `${port}`);
  },
  Effect.catchTag('ServeError', ({ cause }) => {
    return Effect.logWarning('announcements_not_served').pipe(Effect.annotateLogs('reason', thrownText(cause)), Effect.as(Record.empty<string, string>()));
  }),
);

/**
 * Has announcements made in the background for the scope, for the Shows that want them. They are made one after the
 * other, since the voice needs much memory; closing the scope breaks off the one that is being made.
 */
const makeInBackground = Effect.gen(function* () {
  const making = yield* FiberMap.make<AnnouncementId, MadeAnnouncement, never>();
  const run = yield* FiberMap.runtime(making)<AnnouncementServices>();
  const shows = yield* noShows;

  const queue = {
    isWanted: (id: AnnouncementId) => {
      return Effect.sync(() => {
        return isWantedBy(shows, id);
      });
    },
    turns: yield* Semaphore.make(1),
  };

  /**
   * Has the announcement of the next Show made, unless it is being made: gives what makes it.
   */
  const start = Effect.fnUntraced(function* (id: AnnouncementId, words: AnnouncementWords) {
    expectShow(shows, id);

    // `onlyIfMissing` would give a fiber that has ended in place of the one that runs.
    const running = yield* FiberMap.get(making, id);

    return Option.getOrElse(running, () => {
      // Unlike `FiberMap.run`, this does not break off who asks as the Launcher quits.
      return run(id, bring(queue, id, words));
    });
  });

  return {
    making,
    shows,
    start,
  };
});

/**
 * What a Show is announced with: the making of announcements, and what tells how the voice is.
 */
interface Announcer extends Pick<Effect.Success<typeof makeInBackground>, 'shows' | 'start'> {
  readonly tell: TellVoice;
}

/**
 * Starts Shows whose artist is announced.
 */
const announceWith = ({ shows, start, tell }: Announcer) => {
  return Effect.fn('announce')(function* <Failure>(artist: Option.Option<AnnouncedArtist>, show: AnnouncedShow<Failure>) {
    const words = announcementWords(artist);
    const id = yield* idOf(words);
    const making = yield* start(id, words);

    yield* beginShow(shows, id, {
      ...show,
      onBegun: () => {
        tell(making, unsaidName(artist));
      },
    });

    return id;
  });
};

/**
 * Opens the announcements for the scope.
 */
const openAnnouncements = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<AnnouncementServices>(), Context.pick(AnnouncerVoice, Digest.Digest, FileSystem.FileSystem, LauncherFolder, Path.Path));
  const { making, shows, start } = yield* makeInBackground;
  const starts = yield* Semaphore.make(1);
  const find = findIn(making);

  const stageVariables = yield* servedTo((id, part) => {
    return Effect.provideContext(find(id, part), services);
  });

  const { changes, tell } = yield* voiceTeller(Record.has(stageVariables, PORT_VARIABLE));

  /**
   * Has Shows begin one after the other, whether they are announced or not.
   */
  const inTurn = starts.withPermits(1);

  const announce = announceWith({
    shows,
    start,
    tell,
  });

  return Announcements.of({
    announce: (artist, show) => {
      return announce(artist, show).pipe(inTurn, Effect.provideContext(services));
    },
    beginUnannounced: <Failure>(begin: Effect.Effect<void, Failure>) => {
      return begin.pipe(Effect.andThen(endShows(shows)), inTurn);
    },
    stageVariables,
    voice: changes,
  });
});

/**
 * The announcements of the Opening, spoken by the voice, kept in the Launcher's folder and served to the Stage.
 */
export const spokenAnnouncementsLayer = pipe(Layer.effect(Announcements, openAnnouncements), Layer.provide(Digest.layerWebCrypto));
