import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Set fixtures command, the channels', (it) => {
  it.effect('programs every channel of a moving head, each framing blade by its edge, its insertion and its angle', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(
        [
          'set-fixtures',
          '--group',
          'gap-columns',
          '--index',
          '113',
          '--pan=-270',
          '--tilt',
          '135',
          '--move-speed',
          '0.5',
          '--dimmer',
          '1',
          '--shutter',
          '1',
          '--shutter-mode',
          'random-strobe',
          '--strobe-rate',
          '20',
          '--cyan',
          '0.25',
          '--magenta',
          '0.5',
          '--yellow',
          '0.75',
          '--cto',
          '0.1',
          '--color-wheel',
          '2.5',
          '--zoom',
          '55',
          '--focus-distance',
          '100',
          '--iris',
          '0.5',
          '--light-frost',
          '0.2',
          '--heavy-frost',
          '0',
          '--rotating-gobo',
          '6',
          '--rotating-gobo-angle',
          '720',
          '--rotating-gobo-speed=-600',
          '--static-gobo',
          '3.5',
          '--static-gobo-speed',
          '10',
          '--animation-wheel',
          '1',
          '--animation-wheel-speed=-360',
          '--prism',
          'linear',
          '--prism-angle=-45',
          '--prism-speed',
          '600',
          '--blade-top',
          '0.5',
          '--blade-top-angle=-30',
          '--blade-bottom',
          '0',
          '--blade-bottom-angle',
          '30',
          '--framing-rotation',
          '60',
        ],
        200,
        PLAYED_AS_ASKED,
      );

      const expected = yield* readJson(`{"Command": {"Fixtures": [{"Group": {"Group": "GapColumns"}, "Index": {"Index": 113}, "Parameters": {
        "Pan": {"Values": [-270]}, "Tilt": {"Values": [135]}, "MoveSpeed": {"Values": [0.5]}, "Dimmer": {"Values": [1]}, "Shutter": {"Values": [1]},
        "ShutterMode": {"ShutterMode": "RandomStrobe"}, "StrobeRate": {"Values": [20]}, "Cyan": {"Values": [0.25]}, "Magenta": {"Values": [0.5]},
        "Yellow": {"Values": [0.75]}, "Cto": {"Values": [0.1]}, "ColorWheel": {"Values": [2.5]}, "Zoom": {"Values": [55]}, "FocusDistance": {"Values": [100]},
        "Iris": {"Values": [0.5]}, "LightFrost": {"Values": [0.2]}, "HeavyFrost": {"Values": [0]}, "RotatingGobo": {"Values": [6]},
        "RotatingGoboAngle": {"Values": [720]}, "RotatingGoboSpeed": {"Values": [-600]}, "StaticGobo": {"Values": [3.5]},
        "StaticGoboSpeed": {"Values": [10]}, "AnimationWheel": {"Values": [1]}, "AnimationWheelSpeed": {"Values": [-360]},
        "Prism": {"Prism": "Linear"}, "PrismAngle": {"Values": [-45]}, "PrismSpeed": {"Values": [600]},
        "Framing": [{"Insertion": {"Values": [0.5]}, "Angle": {"Values": [-30]}}, {}, {"Insertion": {"Values": [0]}, "Angle": {"Values": [30]}}],
        "FramingRotation": {"Values": [60]}
      }}]}}`);

      assert.deepStrictEqual(bodies, [stageCallOf('SetFixtures', expected)]);
      assert.deepStrictEqual(printed, ['programmed the Fixtures']);
    });
  });

  it.effect('sets one part of a framing blade alone, keeping the other and each blade before it', () => {
    return Effect.gen(function* () {
      const angled = yield* againstStage(['set-fixtures', '--id', '0', '--blade-left-angle', '12'], 200, PLAYED_AS_ASKED);
      const inserted = yield* againstStage(['set-fixtures', '--id', '0', '--blade-right', '0.3'], 200, PLAYED_AS_ASKED);
      const leftAngled = yield* readJson('{"Command": {"Fixtures": [{"Id": {"Id": 0}, "Parameters": {"Framing": [{}, {}, {}, {"Angle": {"Values": [12]}}]}}]}}');
      const rightInserted = yield* readJson('{"Command": {"Fixtures": [{"Id": {"Id": 0}, "Parameters": {"Framing": [{}, {"Insertion": {"Values": [0.3]}}]}}]}}');

      assert.deepStrictEqual(angled.bodies, [stageCallOf('SetFixtures', leftAngled)]);
      assert.deepStrictEqual(inserted.bodies, [stageCallOf('SetFixtures', rightInserted)]);
      assert.deepStrictEqual(inserted.printed, ['programmed the Fixtures', 'programmed the Fixtures']);
    });
  });
});
