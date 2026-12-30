import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure } from '@effect/vitest/utils';
import { STAGE_OBJECT_PATH } from '@microeinhundert/perihelion-remote-control';
import { sessionQuotes } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';
import { CliError } from 'effect/cli';

import { againstStage } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Get property command', (it) => {
  it.effect('prints a property of the stage’s state, read on the stage actor as the documented session read Seconds, in the words get-state prints it in', () => {
    return Effect.gen(function* () {
      const session = yield* sessionQuotes;
      const seconds = yield* againstStage(['get-property', '--property', 'Seconds'], 200, session.readSeconds);

      const view = yield* againstStage(['get-property', '--property', 'View'], 200, {
        View: 'Floor',
      });

      const controlSource = yield* againstStage(['get-property', '--property', 'ControlSource'], 200, {
        ControlSource: 'Programmer',
      });

      assert.deepStrictEqual(seconds.bodies, [
        {
          access: 'READ_ACCESS',
          objectPath: STAGE_OBJECT_PATH,
          propertyName: 'Seconds',
        },
      ]);
      assert.deepStrictEqual(view.bodies, [
        {
          access: 'READ_ACCESS',
          objectPath: STAGE_OBJECT_PATH,
          propertyName: 'View',
        },
      ]);
      assert.deepStrictEqual(controlSource.printed, ['31.25', '"floor"', '"programmer"']);
    });
  });

  it.effect('refuses a property the stage does not serve, before sending anything', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['get-property', '--property', 'bHidden'], 200, {});

      assertFailure(
        result,
        CliError.ShowHelp.make({
          commandPath: ['remote', 'get-property'],
          errors: [
            CliError.InvalidValue.make({
              expected: 'Expected Seconds, View or ControlSource',
              kind: 'flag',
              option: 'property',
              value: 'bHidden',
            }),
          ],
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });
});
