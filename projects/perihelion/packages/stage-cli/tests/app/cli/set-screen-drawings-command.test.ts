import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Path } from 'effect';

import { RemoteRequestFailed } from '#src/features/remote/model/remote-failures.ts';
import { againstStage, FLICKER_LIMITED, LIMITED, PLAYED_AS_ASKED } from '#tests/helpers/remote-stage.ts';

/**
 * A drawing of one ring.
 */
const RING = '<svg viewBox="0 0 2 2"><circle id="ring" cx="1" cy="1" r="1"/></svg>';

/**
 * The path of a file of the text, `logo.svg`, in a folder of its own.
 */
const drawingFile = Effect.fnUntraced(function* (text: string) {
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'logo.svg': text,
  });

  return path.join(folder, 'logo.svg');
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Set screen drawings command', (it) => {
  it.effect('set-screen-drawings stores the drawing in a file under its name and says where the stage leaves out flashes of what shows it', () => {
    return Effect.gen(function* () {
      const file = yield* drawingFile(RING);
      const { bodies, printed } = yield* againstStage(['set-screen-drawings', '--name', 'Logo', '--svg', file], 200, FLICKER_LIMITED);

      assert.deepStrictEqual(bodies, [
        stageCallOf('SetScreenDrawings', {
          Command: {
            Drawings: [
              {
                Name: 'Logo',
                Svg: RING,
              },
            ],
          },
        }),
      ]);
      assert.deepStrictEqual(printed, ['programmed the drawing Logo', LIMITED]);
    });
  });

  it.effect('set-screen-drawings refuses an empty file by the file’s name, sending nothing', () => {
    return Effect.gen(function* () {
      const file = yield* drawingFile('');
      const { bodies, errored } = yield* againstStage(['set-screen-drawings', '--name', 'Logo', '--svg', file], 200, PLAYED_AS_ASKED);

      assert.deepStrictEqual(errored, [`\nERROR\n  Invalid value for flag --svg: "${file}". Expected 1 to 262144 characters`]);
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('set-screen-drawings refuses a file that is not there by the file’s name, sending nothing', () => {
    return Effect.gen(function* () {
      const file = yield* drawingFile(RING);
      const { bodies, errored } = yield* againstStage(['set-screen-drawings', '--name', 'Logo', '--svg', `${file}.gone`], 200, PLAYED_AS_ASKED);

      assert.deepStrictEqual(errored, [`\nERROR\n  Invalid value for flag --svg: "${file}.gone". Expected the path of a file that can be read`]);
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('set-screen-drawings names a file that is not there as it was typed, and not by its whole path', () => {
    return Effect.gen(function* () {
      const { errored } = yield* againstStage(['set-screen-drawings', '--name', 'Logo', '--svg', 'gone.svg'], 200, PLAYED_AS_ASKED);

      assert.deepStrictEqual(errored, ['\nERROR\n  Invalid value for flag --svg: "gone.svg". Expected the path of a file that can be read']);
    });
  });

  it.effect('set-screen-drawings prints the line and the element where the stage cannot draw the file', () => {
    return Effect.gen(function* () {
      const file = yield* drawingFile('<svg viewBox="0 0 2 2"><text id="word">P</text></svg>');

      const { result } = yield* againstStage(['set-screen-drawings', '--name', 'Logo', '--svg', file], 403, {
        errorMessage: 'Command.Drawings[0].Svg is refused at line 1, <text> "word": text is not taken, since the stage has no fonts; convert the lettering to outlines.',
        field: 'Command.Drawings[0].Svg',
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        RemoteRequestFailed.make({
          message: 'The stage refused this SetScreenDrawings: Command.Drawings[0].Svg is refused at line 1, <text> "word": text is not taken, since the stage has no fonts; convert the lettering to outlines.',
        }),
      );
    });
  });

  it.effect('set-screens shows a stored drawing in a layer', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(['set-screens', '--layer', '{"name": "Mark", "generator": "drawing", "drawing": "Logo", "draw": 0.5}'], 200, PLAYED_AS_ASKED);
      const expected = yield* readJson('{"Command": {"Uses": [{"Layers": [{"Name": "Mark", "Generator": "Drawing", "Drawing": "Logo", "Draw": {"Values": [0.5]}}]}]}}');

      assert.deepStrictEqual(bodies, [stageCallOf('SetScreens', expected)]);
    });
  });

  it.effect('set-screens masks a layer with a stored drawing, and changes the mask in an override', () => {
    return Effect.gen(function* () {
      const { bodies } = yield* againstStage(
        ['set-screens', '--layer', '{"name": "Haze", "generator": "plasma", "mask": {"drawing": "Logo", "isInverted": true, "effects": [{"kind": "glitch"}]}}', '--override', '{"name": "Haze", "mask": {"scale": 1.2, "revealKind": "from-centre"}}'],
        200,
        PLAYED_AS_ASKED,
      );

      const expected = yield* readJson(
        '{"Command": {"Uses": [{"Layers": [{"Name": "Haze", "Generator": "Plasma", "Mask": {"Drawing": "Logo", "bIsInverted": {"bIsInverted": true}, "Effects": [{"Kind": "Glitch"}]}}], "Overrides": [{"Name": "Haze", "Mask": {"Scale": {"Values": [1.2]}, "RevealKind": {"RevealKind": "FromCentre"}}}]}]}}',
      );

      assert.deepStrictEqual(bodies, [stageCallOf('SetScreens', expected)]);
    });
  });

  it.effect('remove-screen-drawings removes every drawing it names', () => {
    return Effect.gen(function* () {
      const { bodies, printed } = yield* againstStage(['remove-screen-drawings', '--name', 'Logo', '--name', 'Crest'], 200, {});
      const expected = yield* readJson('{"Command": {"Names": ["Logo", "Crest"]}}');

      assert.deepStrictEqual(bodies, [stageCallOf('RemoveScreenDrawings', expected)]);
      assert.deepStrictEqual(printed, ['removed Logo, Crest']);
    });
  });
});
