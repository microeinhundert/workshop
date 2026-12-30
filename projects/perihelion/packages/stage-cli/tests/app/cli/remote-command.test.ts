import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertFailure, deepStrictEqual } from '@effect/vitest/utils';
import { STAGE_API_VERSION, StageEndpoint } from '@microeinhundert/perihelion-remote-control';
import { Effect } from 'effect';
import { CliError } from 'effect/cli';

import { RemoteRequestFailed } from '#src/features/remote/model/remote-failures.ts';
import { againstOtherVersion, againstStage, remote } from '#tests/helpers/remote-stage.ts';

/**
 * A stage endpoint where nothing listens.
 */
const NOWHERE = StageEndpoint.of({
  host: '127.0.0.1',
  httpPort: 1,
  webSocketPort: 1,
});

/**
 * The version of the stage's API after the client's.
 */
const NEWER = STAGE_API_VERSION + 1;

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Remote command', (it) => {
  it.effect('fails with RemoteRequestFailed, naming both versions, where the stage speaks another version of the API, and sends it no command', () => {
    return Effect.gen(function* () {
      const { result, sent } = yield* againstOtherVersion(NEWER, ['set-view', '--view', 'crane']);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(sent, 1);
      deepStrictEqual(
        failure,
        RemoteRequestFailed.make({
          message: `The stage speaks version ${NEWER} of its Remote Control API and this client version ${STAGE_API_VERSION}. Bring both to one version: build the stage again (npm run unreal:build) and restart it, or update the client.`,
        }),
      );
    });
  });

  it.effect('fails with RemoteRequestFailed where Remote Control refuses the call', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstStage(['next-act'], 400, {
        errorMessage: 'Function NextAct was not found.',
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        RemoteRequestFailed.make({
          message: 'Remote Control refused NextAct with 400: Function NextAct was not found.',
        }),
      );
    });
  });

  it.effect('takes set-property for no command, before sending anything', () => {
    return Effect.gen(function* () {
      const { bodies, result } = yield* againstStage(['set-property', '--property', 'Seconds', '--value', '0'], 200, {});

      assertFailure(
        result,
        CliError.ShowHelp.make({
          commandPath: ['remote'],
          errors: [
            CliError.UnknownSubcommand.make({
              parent: ['remote'],
              subcommand: 'set-property',
              suggestions: ['get-property'],
            }),
            CliError.UnrecognizedOption.make({
              command: ['remote'],
              option: '--property',
              suggestions: [],
            }),
            CliError.UnrecognizedOption.make({
              command: ['remote'],
              option: '--value',
              suggestions: [],
            }),
          ],
        }),
      );
      assert.deepStrictEqual(bodies, []);
    });
  });

  it.effect('fails with RemoteRequestFailed naming the field where the stage refuses one with 403, the field as its own key as the guard writes it', () => {
    return Effect.gen(function* () {
      const { result } = yield* againstStage(['set-fixtures', '--id', '3', '--dimmer', '1'], 403, {
        errorMessage: 'Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.',
        field: 'Command.Fixtures[1].Index',
      });

      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        RemoteRequestFailed.make({
          message: 'The stage refused this SetFixtures: Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.',
        }),
      );
    });
  });

  it.effect('--websocket and watch reach the stage’s WebSocket port', () => {
    return Effect.gen(function* () {
      const info = yield* remote(['info', '--websocket']).pipe(Effect.provideService(StageEndpoint, NOWHERE), Effect.flip);
      const watched = yield* remote(['watch']).pipe(Effect.provideService(StageEndpoint, NOWHERE), Effect.flip);

      const unreachable = RemoteRequestFailed.make({
        message: 'Remote Control at 127.0.0.1:1 could not be reached: SocketOpenError. Is the stage running (npm run unreal:game)?',
      });

      deepStrictEqual([info, watched], [unreachable, unreachable]);
    });
  });
});
