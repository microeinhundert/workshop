import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { withCapture } from '#tests/helpers/agent-runs.ts';
import { recordOf } from '#tests/helpers/capture-records.ts';
import { flagRefused, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * What the record of a capture taken with the given flags says of where and when it was taken.
 */
const takenWith = Effect.fnUntraced(function* (flags: readonly string[]) {
  const { project } = yield* runStage(['capture', '--name', 'record', ...flags], withCapture());
  const record = yield* recordOf(project, 'record');

  return record.taken;
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Capture command record', (it) => {
  it.effect('names the View and the second of the Show the capture held, as its flags take them', () => {
    return Effect.gen(function* () {
      const taken = yield* takenWith(['--view', 'in-crowd', '--time', '42.6']);

      assert.deepStrictEqual(taken, {
        playing: false,
        seconds: 42.6,
        view: 'in-crowd',
      });
    });
  });

  it.effect('never names a second the built-in Score does not reach, which the capture refuses before anything runs', () => {
    return Effect.gen(function* () {
      const { lines, result } = yield* runStage(['capture', '--time', '200']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        flagRefused(['stage', 'capture'], {
          expected: 'Expected 0 to 90',
          option: 'time',
          value: '200',
        }),
      );
      assert.deepStrictEqual(lines, []);
    });
  });

  it.effect('names the camera placed by hand in place of the View, which the frame does not show', () => {
    return Effect.gen(function* () {
      const taken = yield* takenWith(['--view', 'crane', '--time', '16.25', '--camera=-7.6,2.1,2.8', '--target=-1,1.5,0.25']);

      assert.deepStrictEqual(taken, {
        camera: '-7.6,2.1,2.8',
        focal_length: 50,
        playing: false,
        seconds: 16.25,
        target: '-1,1.5,0.25',
      });
    });
  });

  it.effect('names the second of the Opening and whose name it shows in place of a second of the Show', () => {
    return Effect.gen(function* () {
      const named = yield* takenWith(['--opening', '20', '--artist', 'Björk Guðmundsdóttir']);
      const played = yield* takenWith(['--opening', '0', '--playing', '--sequence', '60']);

      assert.deepStrictEqual(named, {
        artist: 'Björk Guðmundsdóttir',
        opening: 20,
        playing: false,
        view: 'floor',
      });
      assert.deepStrictEqual(played, {
        opening: 0,
        playing: true,
        view: 'floor',
      });
    });
  });

  it.effect('says that the Show played on from the second asked, and names that one though a run starts earlier for a sequence', () => {
    return Effect.gen(function* () {
      const frame = yield* takenWith(['--time', '40', '--playing']);
      const sequence = yield* takenWith(['--time', '40', '--playing', '--sequence', '60']);

      const expected = {
        playing: true,
        seconds: 40,
        view: 'floor',
      };

      assert.deepStrictEqual(frame, expected);
      assert.deepStrictEqual(sequence, expected);
    });
  });

  it.effect('names, where no flag does, the View and the second the stage launches at, a sequence that plays included', () => {
    return Effect.gen(function* () {
      const frame = yield* takenWith([]);
      const sequence = yield* takenWith(['--playing', '--sequence', '60']);

      const expected = {
        playing: true,
        seconds: 2.8,
        view: 'floor',
      };

      assert.deepStrictEqual(frame, expected);
      assert.deepStrictEqual(sequence, expected);
    });
  });
});
