import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { readJson, stageCallOf } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { ProgrammerTargetUnnamed, RailTravelRefused } from '#src/features/remote/model/remote-failures.ts';
import { againstStage } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Set trusses command', (it) => {
  it.effect('set-trusses programs a Flown batten, and fails with ProgrammerTargetUnnamed where it names none or two', () => {
    return Effect.gen(function* () {
      const flown = yield* againstStage(['set-trusses', '--flown', '19', '--travel', '1'], 200, {});
      const both = yield* againstStage(['set-trusses', '--rail', '0', '--flown', '0', '--height', '8'], 200, {});
      const expected = yield* readJson('{"Command": {"Rails": [], "Flown": [{"Index": 19, "Parameters": {"Travel": {"Travel": 1}}}]}}');
      const failure = yield* Effect.flip(Effect.fromResult(both.result));

      assert.deepStrictEqual(flown.bodies, [stageCallOf('SetTrusses', expected)]);
      deepStrictEqual(
        failure,
        ProgrammerTargetUnnamed.make({
          message: 'Name the truss to program: --rail <0 to 6> or --flown <0 to 19>',
        }),
      );
      assert.deepStrictEqual(both.bodies, []);
    });
  });

  it.effect('set-trusses fails with RailTravelRefused where it gives a Rail a travel, sending nothing', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-trusses', '--rail', '3', '--travel', '0.5'], 200, {});
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        RailTravelRefused.make({
          message: 'A Rail stands on the deck and travels nowhere: --travel moves a Flown batten (--flown <0 to 19>)',
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });
});
