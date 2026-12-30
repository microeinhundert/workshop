import { NodeServices, NodeSocketServer } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Duration, Effect } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { CASE_TIMEOUT, controlAt, endOf, isGroupLeft, programOf, runWhere, STAND_IN_VERSION, standIn, startedElsewhere, startedStage } from '#tests/helpers/playback/stage-fixtures.ts';
import { withoutListing } from '#tests/helpers/playback/stage-spawners.ts';

describe(
  'The control of a Stage whose port is taken',
  {
    timeout: Duration.toMillis(CASE_TIMEOUT),
  },
  () => {
    layer(NodeServices.layer, {
      excludeTestServices: true,
    })((it) => {
      it.effect('starts nothing beside a Stage it did not start, and leaves that one alone', () => {
        return Effect.gen(function* () {
          const other = yield* standIn();
          const otherPid = yield* startedElsewhere(other);

          const stage = yield* standIn({
            port: other.endpoint.webSocketPort,
          });

          const stageControl = yield* controlAt(stage.endpoint);

          yield* stageControl.start(stage);
          yield* runWhere(stageControl, StageRun.guards.PortTaken);
          yield* stageControl.stop;

          const hasRun = yield* stage.hasRun;
          const isOtherLeft = yield* isGroupLeft(otherPid);

          assert.isFalse(hasRun);
          assert.isTrue(isOtherLeft);
        });
      });

      it.effect('closes its own Stage where another takes the port while it starts, and leaves that one alone', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'silent',
          });

          const other = yield* standIn({
            port: stage.endpoint.webSocketPort,
          });

          const stageControl = yield* controlAt(stage.endpoint);

          yield* stageControl.start(stage);

          const pid = yield* stage.pid;
          const otherPid = yield* startedElsewhere(other);

          yield* runWhere(stageControl, StageRun.guards.PortTaken);

          const isLeft = yield* isGroupLeft(pid);
          const isOtherLeft = yield* isGroupLeft(otherPid);

          assert.isFalse(isLeft);
          assert.isTrue(isOtherLeft);
        });
      });

      it.effect('closes its own Stage where a program that is no Stage takes the port while it starts', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'silent',
          });

          const stageControl = yield* controlAt(stage.endpoint);

          yield* stageControl.start(stage);

          const pid = yield* stage.pid;

          yield* NodeSocketServer.make({
            host: stage.endpoint.host,
            port: stage.endpoint.webSocketPort,
          });

          yield* runWhere(stageControl, StageRun.guards.PortTaken);

          const isLeft = yield* isGroupLeft(pid);

          assert.isFalse(isLeft);
        });
      });

      it.effect('loses its own Stage, and says nothing of the port, where that one had ended before another took it', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();
          const stageControl = yield* controlAt(stage.endpoint);

          // What the program leaves behind holds its output open, so its end is seen only at the next look.
          const executable = yield* programOf(unindent`
            #!/bin/sh
            printf %s "$$" > "$0.pid"
            sleep 60 &
          `);

          yield* stageControl.start({
            executable,
            version: STAND_IN_VERSION,
          });
          yield* endOf(`${executable}.pid`);

          yield* NodeSocketServer.makeWebSocket({
            host: stage.endpoint.host,
            port: stage.endpoint.webSocketPort,
          });

          const run = yield* runWhere(stageControl, StageRun.isAnyOf(['Lost', 'PortTaken']));

          assert.strictEqual(run._tag, 'Lost');
        });
      });

      it.effect('starts once the port is free again', () => {
        return Effect.gen(function* () {
          const other = yield* standIn();

          const stage = yield* standIn({
            port: other.endpoint.webSocketPort,
          });

          const stageControl = yield* controlAt(stage.endpoint);

          yield* Effect.scoped(
            Effect.gen(function* () {
              yield* startedElsewhere(other);
              yield* stageControl.start(stage);
              yield* runWhere(stageControl, StageRun.guards.PortTaken);
            }),
          );

          yield* stageControl.start(stage);

          const run = yield* runWhere(stageControl, StageRun.guards.Running);

          assert.strictEqual(run.seconds, 2.5);
        });
      });

      it.effect('runs the Stage on a machine without lsof', () => {
        return Effect.gen(function* () {
          const { pid, stageControl } = yield* startedStage();

          yield* stageControl.stop;

          const isLeft = yield* isGroupLeft(pid);

          assert.isFalse(isLeft);
        }).pipe(withoutListing);
      });
    });
  },
);
