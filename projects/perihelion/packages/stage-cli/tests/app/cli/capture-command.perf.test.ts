import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { Effect, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { ProfileUnreadable } from '#src/features/profile/model/profile-failures.ts';
import { withCapture } from '#tests/helpers/agent-runs.ts';
import { recordOf } from '#tests/helpers/capture-records.ts';
import { cutProfileText, frameOf, profileText, switchTo } from '#tests/helpers/gpu-profiles.ts';
import { lastLine, runStage } from '#tests/helpers/stage-runs.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Capture command, frame times', (it) => {
  it.effect('capture --perf prints where the frame times are and the longest frames with their moment, and adds these to the record of the times', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { lines, project, result } = yield* runStage(
        ['capture', '--name', 'crane', '--perf', '20'],
        withCapture({
          profile: profileText([frameOf(900), frameOf(15, switchTo(0)), frameOf(15), frameOf(412)]),
        }),
      );

      const printed = yield* TestConsole.logLines;
      const record = yield* recordOf(project, 'crane.perf');

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), 'Agent.Capture crane 30,74:Perihelion.Alternate 21 1 Agent.PerfCapture 20 crane');
      assert.deepStrictEqual(printed, [`captured ${path.join(project, 'Saved/Agent/crane.png')}`, `measured ${path.join(project, 'Saved/Agent/crane.perf.json')}`, 'longest frames: 417 ms at 0.02 s, 20 ms at 0 s']);
      assert.deepStrictEqual(record.longest_frames, [
        {
          at_seconds: 0.02,
          frame_ms: 417,
        },
        {
          at_seconds: 0,
          frame_ms: 20,
        },
      ]);
    });
  });

  it.effect('capture --perf fails with ProfileUnreadable where the engine left the profile of the frame times open', () => {
    return Effect.gen(function* () {
      const { result } = yield* runStage(
        ['capture', '--perf', '20'],
        withCapture({
          profile: cutProfileText([frameOf(15, switchTo(0))]),
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, ProfileUnreadable);
    });
  });
});
