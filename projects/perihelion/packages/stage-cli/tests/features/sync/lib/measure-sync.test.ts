import { NodeServices } from '@effect/platform-node';
import { assert, inject, layer } from '@effect/vitest';
import { inRealTime, printedText } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { measureSync } from '#src/features/sync/lib/measure-sync.ts';
import { SyncReport } from '#src/features/sync/model/sync-report.ts';
import { FILM, SCREEN } from '#tests/helpers/heard-recordings.ts';
import type { MadeRecording } from '#tests/helpers/made-recordings.ts';
import { writeRecording } from '#tests/helpers/recording-files.ts';

/**
 * How long a case may take: writing six minutes and measuring them takes about 10 seconds alone.
 */
const RECORDING_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * The report the measurement printed.
 */
const printedReport = Effect.flatMap(Effect.map(TestConsole.logLines, printedText), Schema.decodeEffect(Schema.fromJsonString(SyncReport)));

/**
 * What the command says of a recording written as a file: the clicks heard, and the hits and the mean of each round.
 */
const measured = Effect.fnUntraced(
  function* (made: MadeRecording, name: string) {
    const file = yield* writeRecording(made, name);
    yield* measureSync(file);

    return yield* printedReport;
  },
  inRealTime('writing and measuring a recording', Duration.seconds(100)),
);

/**
 * Whether a machine lacks `ffmpeg`, which writes and reads the recordings.
 */
const LACKS_FFMPEG = !inject('hasFfmpeg');

/**
 * Asserts that every click was heard and that each round has all its hits, with a mean near the one given.
 */
const assertMeasured = ({ clicks, rounds }: typeof SyncReport.Type, expected: number) => {
  assert.strictEqual(clicks, 768);
  assert.deepStrictEqual(
    Array.map(rounds, ({ hits, mean, uncertainty }) => {
      return [hits, Math.abs(mean - expected) < 2 * uncertainty];
    }),
    Array.replicate([6, true], 4),
  );
};

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Measured recording', (it) => {
  it.effect.skipIf(LACKS_FFMPEG)(
    'gives the offset of an even recording of the screen, whose sound begins after its picture and has a short gap',
    () => {
      return Effect.gen(function* () {
        const report = yield* measured(SCREEN, 'screen.mp4');

        assertMeasured(report, 25);
      });
    },
    RECORDING_TIMEOUT,
  );

  it.effect.skipIf(LACKS_FFMPEG)(
    'gives the offset of a film with frames of uneven length, noise and a room’s sounds, less its exposure',
    () => {
      return Effect.gen(function* () {
        const report = yield* measured(FILM, 'film.mov');

        assertMeasured(report, -34);
      });
    },
    RECORDING_TIMEOUT,
  );
});
