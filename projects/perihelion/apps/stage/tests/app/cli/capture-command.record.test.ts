import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { withCapture } from '#tests/helpers/agent-runs.ts';
import { recordOf } from '#tests/helpers/capture-records.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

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

  it.effect('names, where no flag does, the View and the second the stage opens on, and the start of the Score for a sequence that plays', () => {
    return Effect.gen(function* () {
      const frame = yield* takenWith([]);
      const sequence = yield* takenWith(['--playing', '--sequence', '60']);

      assert.deepStrictEqual(frame, {
        playing: true,
        seconds: 2.8,
        view: 'floor',
      });
      assert.deepStrictEqual(sequence, {
        playing: true,
        seconds: 0,
        view: 'floor',
      });
    });
  });
});
