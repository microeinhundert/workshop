import { thrownText } from '@microeinhundert/effect-kit';
import { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Array, Cause, Context, Effect, Fiber, FiberMap, FileSystem, Function, Layer, Match, MutableRef, Option, Path, pipe, Schema, Semaphore } from 'effect';
import { Digest } from 'effect/crypto';

import { serveAnnouncements } from '#src/features/announcement/api/announcement-server.ts';
import { isKept, keep, readKept } from '#src/features/announcement/api/kept-announcements.ts';
import type { AnnouncedArtist } from '#src/features/announcement/model/announced-artist.ts';
import { AnnouncementFailure, type AnnouncementNotKept, VoiceFailed } from '#src/features/announcement/model/announcement-failures.ts';
import { type AnnouncementPart, type AnnouncementWords, announcementWords } from '#src/features/announcement/model/announcement.ts';
import { Announcements } from '#src/features/announcement/model/announcements.ts';
import { AnnouncerVoice } from '#src/features/announcement/model/announcer-voice.ts';
import { VOICE_VERSION } from '#src/features/announcement/model/voice-files.ts';
import { crashReporterFor } from '#src/shared/lib/report-crash.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * The variable that tells the Stage on which port of the loopback address the announcements are.
 */
const PORT_VARIABLE = 'PERIHELION_ANNOUNCEMENTS_PORT';

/**
 * What the announcements are made and kept with.
 */
type AnnouncementServices = AnnouncerVoice | FileSystem.FileSystem | LauncherFolder | Path.Path;

/**
 * The ID of an announcement: a hash of its words and of the voice that speaks them.
 */
const idOf = Effect.fnUntraced(function* ({ greeting, welcome }: AnnouncementWords) {
  const digest = yield* Digest.Digest;
  const text = Array.join([`${VOICE_VERSION}`, greeting, welcome], '\n');

  const hash = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(text));

  return AnnouncementId.make(hash);
});

/**
 * Why no announcement came about, in the few words a log may hold: never the artist's name, nor a folder's.
 */
const reasonOf = Match.type<AnnouncementFailure>().pipe(
  Match.tag('VoiceFailed', ({ reason }) => {
    return reason;
  }),
  Match.tag('VoiceMissing', ({ file }) => {
    return `${file} cannot be read`;
  }),
  Match.tag('AnnouncementNotKept', Function.constant('the disk refused it')),
  Match.exhaustive,
);

/**
 * Says in the log why there is no announcement. The Opening plays without one.
 */
const logFailure = (failure: AnnouncementFailure) => {
  return Effect.logWarning('announcement_failed').pipe(
    Effect.annotateLogs({
      failure: failure._tag,
      reason: reasonOf(failure),
    }),
  );
};

/**
 * Reports a crash as an announcement is made, but for the failure it may have come after.
 */
const reportCrash = crashReporterFor(Schema.is(AnnouncementFailure));

/**
 * Shows a crash as a voice that did not speak, once it is reported.
 */
const crashed = (cause: unknown) => {
  return Effect.fail(
    VoiceFailed.make({
      cause,
      reason: 'the Launcher crashed as it made the announcement',
    }),
  );
};

/**
 * Makes an announcement and keeps it.
 */
const make = Effect.fnUntraced(function* (id: AnnouncementId, words: AnnouncementWords) {
  const { speak } = yield* AnnouncerVoice;
  const sounds = yield* speak(words);

  yield* keep(id, sounds);
});

/**
 * What the announcements wait in: turns with the one voice, and which announcement was asked for last.
 */
interface VoiceQueue {
  readonly latest: MutableRef.MutableRef<Option.Option<AnnouncementId>>;
  readonly turns: Semaphore.Semaphore;
}

/**
 * Makes an announcement in its turn, unless it is kept already, which waits for no other, or another was asked for as
 * it waited, which gives it up without a word. Where it fails, the log says so and nothing else ends with it.
 */
const bring = Effect.fnUntraced(
  function* ({ latest, turns }: VoiceQueue, id: AnnouncementId, words: AnnouncementWords) {
    if (yield* isKept(id)) {
      return;
    }

    // Looked at as the turn comes: one that is asked for again while it waits is made after all. Nothing may wait
    // between this look and the end of `bring`, or one asked for again just then would find this still running and be
    // lost.
    const isWanted = Effect.sync(() => {
      return Option.contains(MutableRef.get(latest), id);
    });

    yield* make(id, words).pipe(Effect.when(isWanted), turns.withPermits(1));
  },
  Effect.tapCauseIf(Cause.hasDies, reportCrash),
  Effect.catchDefect(crashed),
  Effect.catch(logFailure),
);

/**
 * Finds a part of an announcement: where it is being made, once it is, and otherwise at once.
 */
const findIn = (making: FiberMap.FiberMap<AnnouncementId>) => {
  return Effect.fnUntraced(
    function* (id: AnnouncementId, part: AnnouncementPart) {
      const running = yield* FiberMap.get(making, id);

      if (Option.isSome(running)) {
        yield* Fiber.await(running.value);
      }

      return yield* readKept(id, part);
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

    return {
      [PORT_VARIABLE]: `${port}`,
    };
  },
  Effect.catchTag('ServeError', ({ cause }) => {
    return Effect.logWarning('announcements_not_served').pipe(Effect.annotateLogs('reason', thrownText(cause)), Effect.as({}));
  }),
);

/**
 * Opens the announcements for the scope. They are made one after the other, since the voice needs much memory, and of
 * those that wait only the one asked for last; closing the scope breaks off the one that is being made.
 */
const openAnnouncements = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<AnnouncementServices | Digest.Digest>(), Context.pick(AnnouncerVoice, Digest.Digest, FileSystem.FileSystem, LauncherFolder, Path.Path));
  const making = yield* FiberMap.make<AnnouncementId>();
  const run = yield* FiberMap.runtime(making)<AnnouncementServices>();

  const queue: VoiceQueue = {
    latest: MutableRef.make(Option.none()),
    turns: yield* Semaphore.make(1),
  };

  const find = findIn(making);

  const stageVariables = yield* servedTo((id, part) => {
    return Effect.provideContext(find(id, part), services);
  });

  return Announcements.of({
    announce: Effect.fn('announce')(function* (artist: Option.Option<AnnouncedArtist>) {
      const words = announcementWords(artist);
      const id = yield* idOf(words);

      // Unlike `FiberMap.run`, this does not break off who asks as the Launcher quits.
      yield* Effect.sync(() => {
        MutableRef.set(queue.latest, Option.some(id));

        return run(id, bring(queue, id, words), {
          onlyIfMissing: true,
        });
      });

      return id;
    }, Effect.provideContext(services)),
    stageVariables,
  });
});

/**
 * The announcements of the Opening, spoken by the voice, kept in the Launcher's folder and served to the Stage.
 */
export const spokenAnnouncementsLayer = pipe(Layer.effect(Announcements, openAnnouncements), Layer.provide(Digest.layerWebCrypto));
