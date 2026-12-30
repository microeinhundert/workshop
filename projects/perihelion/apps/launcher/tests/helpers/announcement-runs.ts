import { provideBuilt } from '@microeinhundert/effect-kit';
import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, Function, Layer, Option, Ref, Stream, String } from 'effect';
import { HttpClient, HttpClientRequest } from 'effect/http';
import { TestClock } from 'effect/testing';

import { spokenAnnouncementsLayer } from '#src/features/announcement/lib/spoken-announcements.ts';
import type { AnnouncedArtist } from '#src/features/announcement/model/announced-artist.ts';
import type { VoiceFailed, VoiceMissing } from '#src/features/announcement/model/announcement-failures.ts';
import type { AnnouncementSounds, AnnouncementWords } from '#src/features/announcement/model/announcement.ts';
import { type AnnouncedShow, Announcements } from '#src/features/announcement/model/announcements.ts';
import { AnnouncerVoice } from '#src/features/announcement/model/announcer-voice.ts';
import { LauncherFolder } from '#src/shared/model/launcher-folder.ts';

/**
 * How a voice of a test speaks.
 */
type Speak = (words: AnnouncementWords) => Effect.Effect<AnnouncementSounds, VoiceFailed | VoiceMissing>;

/**
 * Sounds that say in bytes what a voice would say aloud, so that a test reads what was spoken. Each is as long as so
 * many bytes, longer than an empty WAV file unless a test asks for less.
 */
export const soundsOf = ({ greeting, welcome }: AnnouncementWords, bytes = 64): AnnouncementSounds => {
  const encoder = new TextEncoder();

  return {
    greeting: encoder.encode(String.padEnd(greeting, bytes)),
    welcome: encoder.encode(String.padEnd(welcome, bytes)),
  };
};

/**
 * How many bytes the file of a welcome has that lasts so long: its
 * header, and two bytes for each of the 24,000 samples of a second.
 */
const bytesLasting = (length: Duration.Duration) => {
  return 44 + Math.round(Duration.toSeconds(length) * 24_000) * 2;
};

/**
 * Sounds whose welcome lasts so long, by the size of its file.
 */
export const soundsLasting = (words: AnnouncementWords, welcome: Duration.Duration): AnnouncementSounds => {
  return {
    ...soundsOf(words),
    welcome: soundsOf(words, bytesLasting(welcome)).welcome,
  };
};

/**
 * A voice that waits before it says anything, so that what comes meanwhile waits for
 * it, and tells when it is asked. Once it may go on it gives the sounds it is told to.
 */
export const heldVoiceOf = Effect.fnUntraced(function* (sounds: (words: AnnouncementWords) => AnnouncementSounds) {
  const goOn = yield* Deferred.make<void>();
  const started = yield* Deferred.make<void>();

  /**
   * Speaks once it may.
   */
  const speak: Speak = Effect.fnUntraced(function* (words) {
    yield* Deferred.succeed(started, undefined);
    yield* Deferred.await(goOn);

    return sounds(words);
  });

  return {
    goOn,
    speak,
    started,
  };
});

/**
 * Such a voice, whose sounds are short.
 */
export const heldVoice = heldVoiceOf(soundsOf);

/**
 * Runs an effect with the announcements of a Launcher whose files are in a folder and whose voice speaks as told: gives
 * what the effect gives, and every welcome the voice was asked for.
 */
export const announcing = Effect.fnUntraced(function* <Value, Failure, Requirements>(
  folder: string,
  effect: Effect.Effect<Value, Failure, Announcements | Requirements>,
  speak: Speak = (words) => {
    return Effect.succeed(soundsOf(words));
  },
) {
  const asked = yield* Ref.make<readonly string[]>([]);

  const voiceLayer = Layer.succeed(
    AnnouncerVoice,
    AnnouncerVoice.of({
      speak: (words) => {
        return Effect.andThen(Ref.update(asked, Array.append(words.welcome)), speak(words));
      },
    }),
  );

  const value = yield* effect.pipe(provideBuilt(spokenAnnouncementsLayer.pipe(Layer.provide([voiceLayer, Layer.succeed(LauncherFolder, folder)]))));

  return {
    spoken: yield* Ref.get(asked),
    value,
  };
});

/**
 * A folder of a Launcher nobody has opened.
 */
export const launcherFolder = temporaryDirectory();

/**
 * What the announcements answer to a request for a path, as its status and its text, asked with further headers.
 */
export const answerFor = Effect.fnUntraced(function* (port: string, path: string, headers: { readonly [Name in string]: string } = {}) {
  const httpClient = yield* HttpClient.HttpClient;
  const response = yield* httpClient.execute(HttpClientRequest.setHeaders(HttpClientRequest.get(`http://127.0.0.1:${port}${path}`), headers));
  const text = yield* response.text;

  return {
    status: response.status,
    text: String.trimEnd(text),
    type: response.headers['content-type'],
  };
});

/**
 * An artist nobody corrected.
 */
export const artist = (name: string) => {
  return Option.some({
    name,
    sayAs: Option.none<string>(),
  });
};

/**
 * A Show the Stage takes at once, whose Opening does not end by itself.
 */
export const TAKEN = {
  begin: Function.constant(Effect.void),
  isRefused: Function.constTrue,
  over: Effect.never,
};

/**
 * Has an artist announced for a Show, which the Stage takes unless a test says otherwise: gives the ID.
 */
export const announced = <Failure = never>(known: Option.Option<AnnouncedArtist>, show: AnnouncedShow<Failure> = TAKEN) => {
  return Announcements.use(({ announce }) => {
    return announce(known, show);
  });
};

/**
 * Listens to how the voice is from now on, for so many states.
 */
export const heardStates = Effect.fnUntraced(function* (count: number) {
  const { voice } = yield* Announcements;

  return yield* voice.pipe(
    Stream.take(count),
    Stream.runCollect,
    Effect.forkChild({
      startImmediately: true,
    }),
  );
});

/**
 * What the Stage gets for a part of an announcement.
 */
export const heard = Effect.fnUntraced(function* (id: AnnouncementId, part: string) {
  const { stageVariables } = yield* Announcements;
  const port = yield* Effect.fromNullishOr(stageVariables.PERIHELION_ANNOUNCEMENTS_PORT);

  return yield* answerFor(port, `/${id}/${part}.wav`);
});

/**
 * Has artists announced one after the other, each heard before the next: gives their IDs.
 */
export const announceAll = (names: readonly string[]) => {
  return Effect.forEach(
    names,
    Effect.fnUntraced(function* (name) {
      const id = yield* announced(artist(name));

      yield* heard(id, 'welcome');
      yield* TestClock.adjust(Duration.seconds(1));

      return id;
    }),
    {
      concurrency: 1,
    },
  );
};
