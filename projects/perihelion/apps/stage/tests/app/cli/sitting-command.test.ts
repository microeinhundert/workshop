import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { commandRuns, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Schema, String, Struct } from 'effect';
import { TestConsole } from 'effect/testing';

import { sittingCommand } from '#src/app/cli/sitting-command.ts';
import { recordOf } from '#tests/helpers/capture-records.ts';
import { runSitting } from '#tests/helpers/sitting-runs.ts';

/**
 * The `sitting` command line.
 */
const sitting = commandRuns(sittingCommand);

/**
 * A request of the docs.
 */
const RED_RAILS = {
  functionName: 'SetTrusses',
  parameters: {
    Command: {},
  },
};

/**
 * Reads the function a request calls.
 */
const decodeCall = Schema.decodeUnknownOption(
  Schema.Struct({
    functionName: Schema.String,
  }),
);

/**
 * The function a request calls, none where it names none.
 */
const functionNameOf = (body: Schema.Json) => {
  return Option.map(decodeCall(body), Struct.get('functionName'));
};

/**
 * A folder with the plan of two pictures, the second beside a request.
 */
const plans = temporaryDirectory({
  'plan.json': {
    pictures: [
      {
        name: 'floor',
        seconds: 7.9,
        view: 'floor',
      },
      {
        frames: 90,
        name: 'red-rails',
        requests: [RED_RAILS],
        seconds: 16.25,
        view: 'crane',
        zoom: 1.5,
      },
    ],
  },
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Sitting command', (it) => {
  it.effect('takes every picture in one run, each of a stage released, sent to its scene and then sent its own requests', () => {
    return Effect.gen(function* () {
      const folder = yield* plans;

      const { lines, project, result, sent } = yield* runSitting(sitting(['--plan', `${folder}/plan.json`]), {
        requests: 7,
      });

      const printed = yield* TestConsole.logLines;
      const floor = yield* recordOf(project, 'floor');
      const rails = yield* recordOf(project, 'red-rails');

      assertSuccess(result, undefined);
      assert.deepStrictEqual(Array.map(sent, functionNameOf), Array.map(['Release', 'SetView', 'SetTransport', 'Release', 'SetView', 'SetTransport', 'SetTrusses'], Option.some));
      assert.isTrue(Array.some(lines, String.includes('Perihelion.Alternate 60 1 Agent.Capture sitting-start 1 | Agent.Capture floor 60 | Agent.Capture red-rails 90')));
      assert.deepStrictEqual(floor.taken, {
        playing: false,
        seconds: 7.9,
        view: 'floor',
        zoom: 1,
      });
      assert.deepStrictEqual(rails.requests, [RED_RAILS]);
      assert.deepStrictEqual(printed, [`captured ${project}/Saved/Agent/floor.png`, `captured ${project}/Saved/Agent/red-rails.png`]);
    });
  });
});
