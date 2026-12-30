import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { signalProcess, unindent } from '@microeinhundert/effect-kit';
import { type RemoteEndpoint, STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { inRealTime } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, ErrorReporter, FileSystem, Layer, Path, Ref, Schedule } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import type { StageControl } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { CASE_TIMEOUT, clientOf, controlAt, decodePid, freeze, HANGING_LIMITS, isGroupLeft, programOf, runWhere, STAND_IN_VERSION, standIn, startedStage } from '#tests/helpers/playback/stage-fixtures.ts';
import { namingSpawner } from '#tests/helpers/playback/stage-spawners.ts';

/**
 * Has a running Stage drop its connections, and waits until a command moves the Show to the moment again.
 */
const connectedAgain = Effect.fnUntraced(function* (endpoint: RemoteEndpoint, stageControl: Pick<StageControl['Service'], 'changes' | 'setTransport'>, seconds: number) {
  const client = yield* clientOf(endpoint);

  yield* Effect.ignore(client.nextAct);

  // A command is refused until the connection has come back.
  yield* stageControl
    .setTransport({
      isPlaying: false,
      seconds,
    })
    .pipe(Effect.retry(Schedule.spaced(Duration.millis(100))), inRealTime('the Stage being connected again', Duration.seconds(25)));

  yield* runWhere(stageControl, (run): run is typeof StageRun.cases.Running.Type => {
    return StageRun.guards.Running(run) && run.seconds === seconds;
  });
}, Effect.scoped);

describe(
  'The control of a Stage that is lost',
  {
    timeout: Duration.toMillis(CASE_TIMEOUT),
  },
  () => {
    layer(NodeServices.layer, {
      excludeTestServices: true,
    })((it) => {
      it.effect('loses a Stage that crashes, and starts it again', () => {
        return Effect.gen(function* () {
          const { pid, stage, stageControl } = yield* startedStage();

          yield* signalProcess({
            group: false,
            id: pid,
            signal: 'SIGKILL',
          });

          yield* runWhere(stageControl, StageRun.guards.Lost);

          const refused = yield* Effect.flip(
            stageControl.answerFlashWarning({
              areSoftened: true,
            }),
          );

          yield* stageControl.start(stage);

          const again = yield* runWhere(stageControl, StageRun.guards.Running);

          assert.strictEqual(refused._tag, 'StageCommandRefused');
          assert.strictEqual(again.seconds, 2.5);
        });
      });

      it.effect('loses a Stage that hangs, and ends its process', () => {
        return Effect.gen(function* () {
          const { pid, stageControl } = yield* startedStage({}, HANGING_LIMITS);

          yield* freeze(pid);
          yield* runWhere(stageControl, StageRun.guards.Lost);

          const isLeft = yield* isGroupLeft(pid);

          assert.isFalse(isLeft);
        });
      });

      it.effect('loses a Stage that never answers after its start, and ends its process', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'silent',
          });

          const { pid, spawner } = yield* namingSpawner(stage.executable);

          const stageControl = yield* controlAt(stage.endpoint, {
            start: Duration.seconds(4),
          }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));

          yield* stageControl.start(stage);

          const started = yield* pid;

          yield* runWhere(stageControl, StageRun.guards.Lost);

          const isLeft = yield* isGroupLeft(started);

          assert.isFalse(isLeft);
        });
      });

      it.effect('closes a Stage of another version of the API', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            version: STAGE_API_VERSION + 1,
          });

          const stageControl = yield* controlAt(stage.endpoint);

          yield* stageControl.start(stage);
          yield* runWhere(stageControl, StageRun.guards.VersionMismatch);

          const pid = yield* stage.pid;
          const isLeft = yield* isGroupLeft(pid);

          assert.isFalse(isLeft);
        });
      });

      it.effect('connects again each time the Stage drops the connection', () => {
        return Effect.gen(function* () {
          const { pid, stage, stageControl } = yield* startedStage();

          yield* connectedAgain(stage.endpoint, stageControl, 30);
          yield* connectedAgain(stage.endpoint, stageControl, 45);

          const isLeft = yield* isGroupLeft(pid);

          assert.isTrue(isLeft);
        });
      });

      it.effect('loses a Stage whose program is not there', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();
          const stageControl = yield* controlAt(stage.endpoint);

          yield* stageControl.start({
            executable: `${stage.executable}-missing`,
            version: STAND_IN_VERSION,
          });

          const run = yield* runWhere(stageControl, StageRun.guards.Lost);

          assert.strictEqual(run._tag, 'Lost');
        });
      });

      it.effect('loses a Stage whose start crashes, and reports the crash', () => {
        return Effect.gen(function* () {
          const reported = yield* Ref.make<readonly string[]>([]);
          const services = yield* Effect.context();
          const stage = yield* standIn();

          const crashing = ChildProcessSpawner.make(() => {
            return Effect.die('the spawner broke');
          });

          const reporter = ErrorReporter.layer([
            ErrorReporter.make(({ error }) => {
              Effect.runSyncWith(services)(Ref.update(reported, Array.append(error.message)));
            }),
          ]);

          const stageControl = yield* controlAt(stage.endpoint).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, crashing));

          const reporters = yield* Layer.build(reporter);

          yield* stageControl.start(stage).pipe(Effect.provideContext(reporters));
          yield* runWhere(stageControl, StageRun.guards.Lost);

          const errors = yield* Ref.get(reported);

          assert.deepStrictEqual(errors, ['the spawner broke']);
        });
      });

      it.effect('loses a Stage that has ended while a process it started lives on, and ends that one', () => {
        return Effect.gen(function* () {
          const fileSystem = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const stage = yield* standIn();
          const stageControl = yield* controlAt(stage.endpoint);

          const executable = yield* programOf(unindent`
            #!/bin/sh
            printf %s "$$" > "$0.pid"
            sleep 60 &
          `);

          yield* stageControl.start({
            executable,
            version: STAND_IN_VERSION,
          });

          const [took] = yield* Effect.timed(runWhere(stageControl, StageRun.guards.Lost));

          const text = yield* fileSystem.readFileString(path.join(path.dirname(executable), 'stage.pid'));
          const pid = yield* decodePid(text);
          const isLeft = yield* isGroupLeft(pid);

          assert.isBelow(Duration.toSeconds(took), 10, 'it was lost only once the start took too long');
          assert.isFalse(isLeft);
        });
      });
    });
  },
);
