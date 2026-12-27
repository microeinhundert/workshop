import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { signalProcess } from '@microeinhundert/effect-kit';
import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { printedBy, structuredLogs } from '@microeinhundert/test-kit';
import { Duration, Effect, Layer } from 'effect';
import { TestConsole } from 'effect/testing';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { CASE_TIMEOUT, controlAt, runWhere, standIn, startedElsewhere, startedStage } from '#tests/helpers/playback/stage-fixtures.ts';

/**
 * The line an end of the Stage leaves in the log.
 */
const lineOf = (message: string) => {
  return {
    annotations: {},
    message,
  };
};

describe(
  'The log of a Stage that ends',
  {
    timeout: Duration.toMillis(CASE_TIMEOUT),
  },
  () => {
    // A test console per case, so each reads only what its own Stage logged.
    layer(Layer.mergeAll(NodeServices.layer, structuredLogs, TestConsole.layer), {
      buildPerTest: true,
      excludeTestServices: true,
    })((it) => {
      it.effect('says that the port is taken', () => {
        return Effect.gen(function* () {
          const other = yield* standIn();

          yield* startedElsewhere(other);

          const stage = yield* standIn({
            port: other.endpoint.webSocketPort,
          });

          const stageControl = yield* controlAt(stage.endpoint);

          const { logLines } = yield* printedBy(Effect.andThen(stageControl.start(stage), runWhere(stageControl, StageRun.guards.PortTaken)));

          assert.deepStrictEqual(logLines, [lineOf('stage_port_taken')]);
        });
      });

      it.effect('says that the Stage has another version of the API', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            version: STAGE_API_VERSION + 1,
          });

          const stageControl = yield* controlAt(stage.endpoint);

          const { logLines } = yield* printedBy(Effect.andThen(stageControl.start(stage), runWhere(stageControl, StageRun.guards.VersionMismatch)));

          assert.deepStrictEqual(logLines, [lineOf('stage_version_unsupported')]);
        });
      });

      it.effect('says that the process has ended', () => {
        return Effect.gen(function* () {
          const { pid, stageControl } = yield* startedStage();

          const killed = signalProcess({
            group: false,
            id: pid,
            signal: 'SIGKILL',
          });

          const { logLines } = yield* printedBy(Effect.andThen(killed, runWhere(stageControl, StageRun.guards.Lost)));

          assert.deepStrictEqual(logLines, [
            {
              annotations: {
                status: 'SIGKILL',
              },
              message: 'stage_ended',
            },
          ]);
        });
      });
    });
  },
);
