import { Context, Deferred, Duration, Effect, FileSystem, Function, Layer, Match, Option, Path, Record, Schema } from 'effect';
import { Worker } from 'effect/workers';

import { voiceThreadLayer } from '#src/features/announcement/api/voice-thread.ts';
import { VoiceFailed, VoiceMissing } from '#src/features/announcement/model/announcement-failures.ts';
import type { AnnouncementWords } from '#src/features/announcement/model/announcement.ts';
import { AnnouncerVoice } from '#src/features/announcement/model/announcer-voice.ts';
import { thrownName } from '#src/features/announcement/model/thrown-name.ts';
import { VOICE_FILES } from '#src/features/announcement/model/voice-files.ts';
import { VoiceAnswer, type VoiceRequest } from '#src/features/announcement/model/voice-messages.ts';

/**
 * How long an announcement may take to make. It takes about a second; a model that needs longer than this hangs, and
 * the Opening it was for is over.
 */
const SPEAKING_LIMIT = Duration.seconds(25);

/**
 * How long the thread may take to close before it is ended: the model does not look up from its work.
 */
const CLOSING_GRACE = Duration.millis(500);

/**
 * Where a build of the Launcher has its voice.
 */
export interface VoicePlace {
  /**
   * The folder of the model's files, which `launcher fetch-voice` fills.
   */
  readonly folder: string;
  /**
   * The path of the program the voice's thread runs.
   */
  readonly program: string;
}

/**
 * Reads what the thread answers.
 */
const decodeAnswer = Schema.decodeUnknownEffect(VoiceAnswer);

/**
 * The failure of a voice that took longer than {@link SPEAKING_LIMIT}.
 */
const tooSlow = Effect.failSync(() => {
  return VoiceFailed.make({
    reason: `the voice took longer than ${Duration.format(SPEAKING_LIMIT)}`,
  });
});

/**
 * Reads the files the voice speaks with. They are handed to the thread, which so needs nothing of the disk.
 */
const readVoice = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* Effect.all(
    Record.map(VOICE_FILES, (file) => {
      return Effect.mapError(fileSystem.readFile(path.join(folder, file)), (cause) => {
        return VoiceMissing.make({
          cause,
          file,
        });
      });
    }),
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * Asks a new thread, and closes it with its answer.
 */
const askThread = Effect.fnUntraced(
  function* (request: typeof VoiceRequest.Type) {
    const { spawn } = yield* Worker.WorkerPlatform;
    const { run, send } = yield* spawn(0);
    const answered = yield* Deferred.make<unknown>();

    // The model moves to the thread, so that its many bytes are in memory once.
    yield* send(request, [request.bytes.model.buffer]);

    const answer = yield* Effect.raceFirst(
      Deferred.await(answered),
      run((message) => {
        return Deferred.succeed(answered, message);
      }),
    );

    return yield* decodeAnswer(answer);
  },
  Effect.catchTags({
    SchemaError: (cause) => {
      return Effect.fail(
        VoiceFailed.make({
          cause,
          reason: 'the thread of the voice answered with something else',
        }),
      );
    },
    WorkerError: (error) => {
      // A thread that only stopped threw nothing.
      const how = Option.match(Option.fromUndefinedOr(error.reason.cause), {
        onNone: Function.constant(''),
        onSome: (cause) => {
          return ` with ${thrownName(cause)}`;
        },
      });

      return Effect.fail(
        VoiceFailed.make({
          cause: error,
          reason: `the thread of the voice ended${how}: ${error.message}`,
        }),
      );
    },
  }),
  Effect.timeoutOrElse({
    duration: SPEAKING_LIMIT,
    orElse: Function.constant(tooSlow),
  }),
);

/**
 * Speaks an announcement in a thread of its own.
 */
const speakIn = Effect.fnUntraced(function* (folder: string, words: AnnouncementWords) {
  const bytes = yield* readVoice(folder);

  const answer = yield* askThread({
    bytes,
    words,
  });

  return yield* Match.value(answer).pipe(
    // A crash stays one, so that it is reported as one of the Launcher's own is.
    Match.tag('Crashed', ({ error }) => {
      return Effect.die(
        VoiceFailed.make({
          reason: `the thread of the voice crashed with ${error}`,
        }),
      );
    }),
    Match.tag('Failed', ({ reason }) => {
      return Effect.fail(
        VoiceFailed.make({
          reason,
        }),
      );
    }),
    Match.tag('Spoken', ({ sounds }) => {
      return Effect.succeed(sounds);
    }),
    Match.exhaustive,
  );
});

/**
 * The voice at a place, in a thread that lives as long as one announcement takes, since the model holds a few hundred
 * megabytes and is needed for a second in an hour. The thread is given its files and its words, and asks nothing of the
 * network.
 */
export const threadedVoiceLayer = ({ folder, program }: VoicePlace) => {
  return Layer.effect(
    AnnouncerVoice,
    Effect.gen(function* () {
      const services = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path | Worker.Spawner | Worker.WorkerPlatform>(), Context.pick(FileSystem.FileSystem, Path.Path, Worker.Spawner, Worker.WorkerPlatform));

      return AnnouncerVoice.of({
        speak: (words) => {
          return speakIn(folder, words).pipe(Effect.provideService(Worker.CloseTimeout, CLOSING_GRACE), Effect.provideContext(services));
        },
      });
    }),
  ).pipe(Layer.provide(voiceThreadLayer(program)));
};
