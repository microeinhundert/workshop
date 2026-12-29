import { crashReporterFor } from '@microeinhundert/effect-kit';
import { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Array, Cause, Duration, Effect, type FileSystem, Function, Match, Option, type Path, Schema, type Semaphore } from 'effect';
import { Digest } from 'effect/crypto';

import { isKept, keep, keptLength } from '#src/features/announcement/api/kept-announcements.ts';
import { AnnouncementFailure, VoiceFailed } from '#src/features/announcement/model/announcement-failures.ts';
import { type AnnouncementWords, GENERIC_WORDS, LONGEST_WELCOME, type MadeAnnouncement } from '#src/features/announcement/model/announcement.ts';
import { AnnouncerVoice } from '#src/features/announcement/model/announcer-voice.ts';
import { VOICE_VERSION } from '#src/features/announcement/model/voice-files.ts';
import type { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * What an announcement waits in: turns with the one voice, and whether it is still wanted as its turn comes.
 */
interface VoiceQueue {
  readonly isWanted: (id: AnnouncementId) => Effect.Effect<boolean>;
  readonly turns: Semaphore.Semaphore;
}

/**
 * The ID of an announcement: a hash of its words and of the voice that speaks them.
 */
export const idOf = Effect.fnUntraced(function* ({ greeting, welcome }: AnnouncementWords) {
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
export const logFailure = (failure: AnnouncementFailure) => {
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
 * Makes an announcement once its turn has come, unless another made it while it waited (the generic words stand in for
 * several names) or nobody wants it any more, which gives it up without a word. Gives whether it is there now.
 */
const makeInTurn = Effect.fnUntraced(function* (isWanted: VoiceQueue['isWanted'], id: AnnouncementId, words: AnnouncementWords) {
  if (yield* isKept(id)) {
    return true;
  }

  // Looked at as the turn comes: one that is asked for again while it waits is made after all.
  const made = yield* Effect.when(make(id, words), isWanted(id));

  return Option.isSome(made);
});

/**
 * Makes an announcement in its turn, unless it is kept already, which waits for no other. Gives whether it is there
 * now.
 */
const bringWorded = Effect.fnUntraced(function* ({ isWanted, turns }: VoiceQueue, id: AnnouncementId, words: AnnouncementWords) {
  if (yield* isKept(id)) {
    return true;
  }

  return yield* turns.withPermits(1)(makeInTurn(isWanted, id, words));
});

/**
 * The ID of the generic words.
 */
const genericId = idOf(GENERIC_WORDS);

/**
 * Whether the welcome of a kept announcement is longer than the Stage is given: one that was made just now, or one
 * that was kept before there was such a rule. The generic words are never held to be, since nothing could take their
 * place.
 */
const isTooLong = Effect.fnUntraced(function* (id: AnnouncementId) {
  if (id === (yield* genericId)) {
    return false;
  }

  const length = yield* keptLength(id, 'welcome');

  return Option.exists(length, Duration.isGreaterThan(LONGEST_WELCOME));
});

/**
 * The announcement the Stage gets where it asks for one: itself, or the generic words where its welcome is too long.
 */
export const servedFor = Effect.fnUntraced(function* (id: AnnouncementId) {
  if (yield* isTooLong(id)) {
    return yield* genericId;
  }

  return id;
});

/**
 * What became of an announcement that is not there.
 */
const ABSENT: MadeAnnouncement = 'absent';

/**
 * Brings an announcement about: makes it as {@link bringWorded} does, measures its welcome, and where that came out
 * too long has the generic words there in its place, made in a turn of their own unless they are kept. Where it fails,
 * the log says so and nothing else ends with it. Gives what became of it.
 *
 * Nothing may wait between the last look at whether it is wanted and the end of this, or one asked for again just then
 * would find this still running and be lost.
 */
export const bring = Effect.fnUntraced(
  function* (queue: VoiceQueue, id: AnnouncementId, words: AnnouncementWords): Effect.fn.Return<MadeAnnouncement, AnnouncementFailure, AnnouncerVoice | Digest.Digest | FileSystem.FileSystem | LauncherFolder | Path.Path> {
    if (!(yield* bringWorded(queue, id, words))) {
      return 'absent';
    }

    if (!(yield* isTooLong(id))) {
      return 'asWorded';
    }

    yield* Effect.logInfo('announcement_too_long');

    const generic = yield* genericId;

    // Wanted for as long as the one it stands in for is.
    const isThere = yield* bringWorded(
      {
        ...queue,
        isWanted: Function.constant(queue.isWanted(id)),
      },
      generic,
      GENERIC_WORDS,
    );

    if (!isThere) {
      return 'absent';
    }

    return 'withoutName';
  },
  Effect.tapCauseIf(Cause.hasDies, reportCrash),
  Effect.catchDefect(crashed),
  Effect.catch((error: AnnouncementFailure) => {
    return Effect.as(logFailure(error), ABSENT);
  }),
);
