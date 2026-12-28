import { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Array, Cause, Effect, Function, Match, Option, Schema, type Semaphore } from 'effect';
import { Digest } from 'effect/crypto';

import { isKept, keep } from '#src/features/announcement/api/kept-announcements.ts';
import { AnnouncementFailure, VoiceFailed } from '#src/features/announcement/model/announcement-failures.ts';
import type { AnnouncementWords } from '#src/features/announcement/model/announcement.ts';
import { AnnouncerVoice } from '#src/features/announcement/model/announcer-voice.ts';
import { VOICE_VERSION } from '#src/features/announcement/model/voice-files.ts';
import { crashReporterFor } from '#src/shared/lib/report-crash.ts';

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
 * Makes an announcement in its turn, unless it is kept already, which waits for no other, or nobody wants it any more
 * as its turn comes, which gives it up without a word. Where it fails, the log says so and nothing else ends with it.
 * Gives whether the announcement is there now.
 */
export const bring = Effect.fnUntraced(
  function* ({ isWanted, turns }: VoiceQueue, id: AnnouncementId, words: AnnouncementWords) {
    if (yield* isKept(id)) {
      return true;
    }

    // Looked at as the turn comes: one that is asked for again while it waits is made after all. Nothing may wait
    // between this look and the end of `bring`, or one asked for again just then would find this still running and be
    // lost.
    const made = yield* make(id, words).pipe(Effect.when(isWanted(id)), turns.withPermits(1));

    return Option.isSome(made);
  },
  Effect.tapCauseIf(Cause.hasDies, reportCrash),
  Effect.catchDefect(crashed),
  Effect.catch((error: AnnouncementFailure) => {
    return Effect.as(logFailure(error), false);
  }),
);
