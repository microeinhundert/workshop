import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Path } from 'effect';

import { CaptureRecordUnreadable } from '#src/features/captures/model/capture-failures.ts';
import { CaptureSettingRepeated } from '#src/features/placement/model/placement-failures.ts';
import { withCapture } from '#tests/helpers/agent-runs.ts';
import { recordOf } from '#tests/helpers/capture-records.ts';
import { flagRefused, lastLine, runStage } from '#tests/helpers/stage-runs.ts';

/**
 * The path of the capture command, as its help is shown for.
 */
const CAPTURE = ['stage', 'capture'];

/**
 * What `--set` asks for where it refuses a setting.
 */
const SETTING_EXPECTED = 'Expected <name>=<number> for a console variable of r., sg., fx., t. or Perihelion., such as r.Lumen.Reflections.Allow=0';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Capture command settings', (it) => {
  it.effect('capture sets each console variable --set names for its run alone, after the screen percentage, and records them and the internal resolution in the capture’s record beside what the engine wrote', () => {
    return Effect.gen(function* () {
      const { lines, project, result } = yield* runStage(['capture', '--name', 'haze', '--screen-percentage', '50', '--set', 'r.Lumen.Reflections.Allow=0', '--set', 'Perihelion.Air.Haze=0.5'], withCapture());

      assertSuccess(result, undefined);
      assert.include(lastLine(lines), '-ini:Engine:[ConsoleVariables]:r.ScreenPercentage=50 -ini:Engine:[ConsoleVariables]:r.Lumen.Reflections.Allow=0 -ini:Engine:[ConsoleVariables]:Perihelion.Air.Haze=0.5 -AgentMode');

      const record = yield* recordOf(project, 'haze');

      assert.deepStrictEqual(record, {
        back_buffer: [1920, 1080],
        cvars: {
          'r.ScreenPercentage': '0',
        },
        internal_resolution: [1172, 660],
        name: 'captured',
        requests: [],
        set_cvars: {
          'Perihelion.Air.Haze': '0.5',
          'r.Lumen.Reflections.Allow': '0',
          'r.ScreenPercentage': '50',
        },
        taken: {
          playing: true,
          seconds: 2.8,
          view: 'floor',
        },
      });
    });
  });

  it.effect('capture records that it set no console variable where it set none', () => {
    return Effect.gen(function* () {
      const { project } = yield* runStage(['capture', '--name', 'plain'], withCapture());
      const record = yield* recordOf(project, 'plain');

      assert.deepStrictEqual(record.set_cvars, {});
    });
  });

  it.effect('capture refuses a setting of a variable outside the renderer, the scalability groups, the effects, the timing and the stage, or not set to a number, before anything runs', () => {
    return Effect.forEach(
      ['net.MaxPlayersOverride=2', 'WebControl.EnableServerOnStartup=1', 'r.Lumen.Reflections.Allow', 'r.setres=1280x720', 'r.ScreenPercentage=0x10', 'r=1', 'r.=1'],
      (setting) => {
        return Effect.gen(function* () {
          const { lines, result } = yield* runStage(['capture', '--set', setting]);
          const failure = yield* Effect.flip(Effect.fromResult(result));

          deepStrictEqual(
            failure,
            flagRefused(CAPTURE, {
              expected: SETTING_EXPECTED,
              option: 'set',
              value: setting,
            }),
          );
          assert.deepStrictEqual(lines, []);
        });
      },
      {
        concurrency: 1,
        discard: true,
      },
    );
  });

  it.effect('capture takes a variable name in any case and a negative or decimal number', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runStage(['capture', '--set', 'SG.ShadowQuality=-1', '--set', 'fx.Niagara.QualityLevel=2', '--set', 't.MaxFPS=30.5'], withCapture());

      assert.include(lastLine(lines), '-ini:Engine:[ConsoleVariables]:SG.ShadowQuality=-1 -ini:Engine:[ConsoleVariables]:fx.Niagara.QualityLevel=2 -ini:Engine:[ConsoleVariables]:t.MaxFPS=30.5 -AgentMode');
    });
  });

  it.effect('capture fails with CaptureSettingRepeated where it sets one variable twice, in any case or by --screen-percentage, before anything runs', () => {
    return Effect.gen(function* () {
      const twice = yield* runStage(['capture', '--set', 'r.Lumen.Reflections.Allow=0', '--set', 'R.LUMEN.REFLECTIONS.ALLOW=1']);
      const screen = yield* runStage(['capture', '--screen-percentage', '50', '--set', 'r.screenpercentage=70']);
      const twiceFailure = yield* Effect.flip(Effect.fromResult(twice.result));
      const screenFailure = yield* Effect.flip(Effect.fromResult(screen.result));

      deepStrictEqual(
        twiceFailure,
        CaptureSettingRepeated.make({
          message: 'The capture sets r.Lumen.Reflections.Allow more than once (--screen-percentage sets r.ScreenPercentage): give each console variable one value.',
        }),
      );
      deepStrictEqual(
        screenFailure,
        CaptureSettingRepeated.make({
          message: 'The capture sets r.ScreenPercentage more than once (--screen-percentage sets r.ScreenPercentage): give each console variable one value.',
        }),
      );
      assert.deepStrictEqual([...twice.lines, ...screen.lines], []);
    });
  });

  it.effect('capture fails with CaptureRecordUnreadable, naming the record, where the record beside the frame is no JSON object', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { project, result } = yield* runStage(
        ['capture', '--name', 'broken'],
        withCapture({
          record: 'not a record',
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, CaptureRecordUnreadable);
      assert.include(failure.message, `The capture's record ${path.join(project, 'Saved/Agent/broken.json')} could not be extended with where, when and with which console variables it was taken: `);
    });
  });

  it.effect('capture fails with CaptureRecordUnreadable, naming the record, where the run’s log names no size the stage’s view rendered at', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const { project, result } = yield* runStage(
        ['capture', '--name', 'unsized'],
        withCapture({
          log: '[2026.12.21-09.14.02:118][  0]LogInit: Display: Running engine for game: Perihelion\n',
        }),
      );

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        CaptureRecordUnreadable.make({
          message: `The capture's record ${path.join(project, 'Saved/Agent/unsized.json')} could not be given the internal resolution: the run's log names no size the stage's view rendered at ("The view renders at <width>x<height>").`,
        }),
      );
    });
  });
});
