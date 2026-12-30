import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { signalProcess } from '@microeinhundert/effect-kit';
import { type RemoteEndpoint, STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import type { InstalledVersion } from '@microeinhundert/updates';
import { Array, Duration, Effect, Ref } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { hungProgram } from '#tests/helpers/playback/hung-program.ts';
import { starterOf } from '#tests/helpers/playback/program-starter.ts';
import { CASE_TIMEOUT, controlAt, runWhere, standIn, startedElsewhere } from '#tests/helpers/playback/stage-fixtures.ts';

/**
 * The stand-in a test starts: its program, and where it answers.
 */
interface TriedStage extends InstalledVersion {
  readonly endpoint: RemoteEndpoint;
}

/**
 * Starts a stand-in, within other limits where some are given, such as the time it may take to get ready: what is done
 * with it, and what its start has said of its Version so far, each word once.
 */
const tried = Effect.fnUntraced(function* (stage: TriedStage, limits?: Parameters<typeof controlAt>[1]) {
  const words = yield* Ref.make<readonly string[]>([]);
  const stageControl = yield* controlAt(stage.endpoint, limits);

  const starter = starterOf(stage, (word) => {
    return Ref.update(words, (heard) => {
      return Array.dedupe([...heard, word]);
    });
  });

  yield* stageControl.startGiven(Effect.succeed(starter));

  return {
    heard: Ref.get(words),
    stageControl,
  };
});

describe(
  'What a start of the Stage says of its Version',
  {
    timeout: Duration.toMillis(CASE_TIMEOUT),
  },
  () => {
    layer(NodeServices.layer, {
      excludeTestServices: true,
    })((it) => {
      it.effect('is that it works once it runs', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();
          const { heard, stageControl } = yield* tried(stage);

          yield* runWhere(stageControl, StageRun.guards.Running);
          const words = yield* heard;

          assert.deepStrictEqual(words, ['begun', 'working']);
        });
      });

      it.effect('is that it failed where it crashes before it runs', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'crashing',
          });

          const { heard, stageControl } = yield* tried(stage);

          yield* runWhere(stageControl, StageRun.guards.Lost);
          const words = yield* heard;

          assert.deepStrictEqual(words, ['begun', 'failed']);
        });
      });

      it.effect('is that it failed where a signal ends it before it runs', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'silent',
          });

          const { heard, stageControl } = yield* tried(stage);
          const pid = yield* stage.pid;

          yield* signalProcess({
            group: false,
            id: pid,
            signal: 'SIGKILL',
          });
          yield* runWhere(stageControl, StageRun.guards.Lost);
          const words = yield* heard;

          assert.deepStrictEqual(words, ['begun', 'failed']);
        });
      });

      it.effect('is that it failed where it speaks another version of the API', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            version: STAGE_API_VERSION + 1,
          });

          const { heard, stageControl } = yield* tried(stage);

          yield* runWhere(stageControl, StageRun.guards.VersionMismatch);
          const words = yield* heard;

          assert.deepStrictEqual(words, ['begun', 'failed']);
        });
      });

      it.effect('is that it failed where its program cannot be started', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();

          const { heard, stageControl } = yield* tried({
            ...stage,
            executable: `${stage.executable}-missing`,
          });

          yield* runWhere(stageControl, StageRun.guards.Lost);
          const words = yield* heard;

          assert.deepStrictEqual(words, ['begun', 'failed']);
        });
      });

      it.effect('is that it began, and no more, where its window is closed before it runs', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'closing',
          });

          const { heard, stageControl } = yield* tried(stage);

          yield* runWhere(stageControl, StageRun.guards.Lost);
          const words = yield* heard;

          assert.deepStrictEqual(words, ['begun']);
        });
      });

      it.effect('is that it began, and no more, where the person cancels it', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'silent',
          });

          const { heard, stageControl } = yield* tried(stage);

          yield* stage.pid;
          yield* stageControl.stop;
          const words = yield* heard;

          assert.deepStrictEqual(words, ['begun']);
        });
      });

      it.effect('is that it began, and no more, where the Launcher quits meanwhile', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'silent',
          });

          // The scope is that of the control, which ends the Stage as it closes.
          const { heard } = yield* tried(stage).pipe(
            Effect.tap(() => {
              return stage.pid;
            }),
            Effect.scoped,
          );

          const words = yield* heard;

          assert.deepStrictEqual(words, ['begun']);
        });
      });

      it.effect('is that it began, and no more, where it does not get ready in time', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'silent',
          });

          const { heard, stageControl } = yield* tried(stage, {
            start: Duration.seconds(2),
          });

          yield* runWhere(stageControl, StageRun.guards.Lost);
          const words = yield* heard;

          assert.deepStrictEqual(words, ['begun']);
        });
      });

      it.effect('is nothing where something else is on the port', () => {
        return Effect.gen(function* () {
          const other = yield* standIn({
            habit: 'late',
          });

          yield* startedElsewhere(other);

          const stage = yield* standIn({
            port: other.endpoint.webSocketPort,
          });

          const { heard, stageControl } = yield* tried(stage);

          yield* runWhere(stageControl, StageRun.guards.PortTaken);
          const words = yield* heard;

          assert.deepStrictEqual(words, []);
        });
      });

      it.effect('is nothing where a program that hangs is on the port', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();

          yield* hungProgram(stage.endpoint);

          const { heard, stageControl } = yield* tried(stage);

          yield* runWhere(stageControl, StageRun.guards.PortTaken);
          const words = yield* heard;
          const hasRun = yield* stage.hasRun;

          assert.deepStrictEqual(words, []);
          assert.isFalse(hasRun);
        });
      });
    });
  },
);
