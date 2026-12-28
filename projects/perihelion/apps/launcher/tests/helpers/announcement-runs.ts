import { provideBuilt } from '@microeinhundert/effect-kit';
import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Layer, Option, Ref, String } from 'effect';
import { HttpClient, HttpClientRequest } from 'effect/http';
import { TestClock } from 'effect/testing';

import { spokenAnnouncementsLayer } from '#src/features/announcement/lib/spoken-announcements.ts';
import type { VoiceFailed, VoiceMissing } from '#src/features/announcement/model/announcement-failures.ts';
import type { AnnouncementSounds, AnnouncementWords } from '#src/features/announcement/model/announcement.ts';
import { Announcements } from '#src/features/announcement/model/announcements.ts';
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
      const { announce } = yield* Announcements;
      const id = yield* announce(artist(name));

      yield* heard(id, 'welcome');
      yield* TestClock.adjust(Duration.seconds(1));

      return id;
    }),
    {
      concurrency: 1,
    },
  );
};
