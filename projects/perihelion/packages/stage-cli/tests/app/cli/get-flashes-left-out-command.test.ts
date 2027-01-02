import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { readJson } from '@microeinhundert/perihelion-remote-control/testing';
import { Effect } from 'effect';

import { againstStage } from '#tests/helpers/remote-stage.ts';

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Get flashes left out command', (it) => {
  it.effect('prints which flashes of the Score are left out as one line of JSON in the client’s words', () => {
    return Effect.gen(function* () {
      const answer = yield* readJson('{"ReturnValue": {"Score": "48a760728fc6880c2d87bfc371b7142e359a7eb48e7f254c69ed1d62c3476008", "bIsLooking": false, "Flashes": [{"Clips": ["strobe-hit"], "TooSoonAfter": ["wall-flash"], "Beats": [33, 34.5]}]}}');

      const { printed } = yield* againstStage(['get-flashes-left-out'], 200, answer);

      assert.deepStrictEqual(printed, ['{"flashes":[{"beats":[33,34.5],"clips":["strobe-hit"],"tooSoonAfter":["wall-flash"]}],"isLooking":false,"score":"48a760728fc6880c2d87bfc371b7142e359a7eb48e7f254c69ed1d62c3476008"}']);
    });
  });
});
