import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('The channels of set-fixtures', (it) => {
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
        "Pan": {"Pan": -270}, "Tilt": {"Tilt": 135}, "MoveSpeed": {"MoveSpeed": 0.5}, "Dimmer": {"Dimmer": 1}, "Shutter": {"Shutter": 1},
        "ShutterMode": {"ShutterMode": "RandomStrobe"}, "StrobeRate": {"StrobeRate": 20}, "Cyan": {"Cyan": 0.25}, "Magenta": {"Magenta": 0.5},
        "Yellow": {"Yellow": 0.75}, "Cto": {"Cto": 0.1}, "ColorWheel": {"ColorWheel": 2.5}, "Zoom": {"Zoom": 55}, "FocusDistance": {"FocusDistance": 100},
        "Iris": {"Iris": 0.5}, "LightFrost": {"LightFrost": 0.2}, "HeavyFrost": {"HeavyFrost": 0}, "RotatingGobo": {"RotatingGobo": 6},
        "RotatingGoboAngle": {"RotatingGoboAngle": 720}, "RotatingGoboSpeed": {"RotatingGoboSpeed": -600}, "StaticGobo": {"StaticGobo": 3.5},
        "StaticGoboSpeed": {"StaticGoboSpeed": 10}, "AnimationWheel": {"AnimationWheel": 1}, "AnimationWheelSpeed": {"AnimationWheelSpeed": -360},
        "Prism": {"Prism": "Linear"}, "PrismAngle": {"PrismAngle": -45}, "PrismSpeed": {"PrismSpeed": 600},
        "Framing": [{"Insertion": {"Insertion": 0.5}, "Angle": {"Angle": -30}}, {}, {"Insertion": {"Insertion": 0}, "Angle": {"Angle": 30}}],
        "FramingRotation": {"FramingRotation": 60}
      }}]}}`);

      assert.deepStrictEqual(bodies, [stageCallOf('SetFixtures', expected)]);
      assert.deepStrictEqual(printed, ['programmed the Fixtures']);
    });
  });

  it.effect('sets one part of a framing blade alone, keeping the other and each blade before it', () => {
    return Effect.gen(function* () {
      const angled = yield* againstStage(['set-fixtures', '--id', '0', '--blade-left-angle', '12'], 200, PLAYED_AS_ASKED);
      const inserted = yield* againstStage(['set-fixtures', '--id', '0', '--blade-right', '0.3'], 200, PLAYED_AS_ASKED);
      const leftAngled = yield* readJson('{"Command": {"Fixtures": [{"Id": {"Id": 0}, "Parameters": {"Framing": [{}, {}, {}, {"Angle": {"Angle": 12}}]}}]}}');
      const rightInserted = yield* readJson('{"Command": {"Fixtures": [{"Id": {"Id": 0}, "Parameters": {"Framing": [{}, {"Insertion": {"Insertion": 0.3}}]}}]}}');

      assert.deepStrictEqual(angled.bodies, [stageCallOf('SetFixtures', leftAngled)]);
      assert.deepStrictEqual(inserted.bodies, [stageCallOf('SetFixtures', rightInserted)]);
      assert.deepStrictEqual(inserted.printed, ['programmed the Fixtures', 'programmed the Fixtures']);
    });
  });
});
