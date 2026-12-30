import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { Array, Duration, Effect, Exit, Number, Option, Ref, Scope, Stream } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { starterOf } from '#tests/helpers/playback/program-starter.ts';
import { CASE_TIMEOUT, clientOf, controlAt, isGroupLeft, runWhere, standIn, startedStage } from '#tests/helpers/playback/stage-fixtures.ts';

/**
 * Whether the Show plays.
 */
const isPlaying = (run: StageRun): run is typeof StageRun.cases.Running.Type => {
  return StageRun.guards.Running(run) && run.isPlaying;
};

/**
 * Whether the Show is held.
 */
const isHeld = (run: StageRun): run is typeof StageRun.cases.Running.Type => {
  return StageRun.guards.Running(run) && !run.isPlaying;
};

describe(
  'The control of the Stage',
  {
    timeout: Duration.toMillis(CASE_TIMEOUT),
  },
  () => {
    layer(NodeServices.layer, {
      excludeTestServices: true,
    })((it) => {
      it.effect('starts the Stage and follows its state', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();
          const stageControl = yield* controlAt(stage.endpoint);
          const before = yield* runWhere(stageControl, StageRun.guards.Stopped);

          yield* stageControl.start(stage);

          const starting = yield* runWhere(stageControl, StageRun.guards.Starting);
          const running = yield* runWhere(stageControl, StageRun.guards.Running);

          assert.deepStrictEqual(
            [before, starting, running],
            [
              StageRun.cases.Stopped.make({}),
              StageRun.cases.Starting.make({}),
              StageRun.cases.Running.make({
                isFlashWarningGiven: false,
                isPlaying: false,
                seconds: 2.5,
              }),
            ],
          );
        });
      });

      it.effect('answers the warning, and the Show that waited for it plays', () => {
        return Effect.gen(function* () {
          const { stage, stageControl } = yield* startedStage();
          const client = yield* clientOf(stage.endpoint);

          yield* stageControl.answerFlashWarning({
            areSoftened: true,
          });

          const playing = yield* runWhere(stageControl, isPlaying);
          const state = yield* client.state;

          assert.isTrue(playing.isFlashWarningGiven);
          assert.isTrue(state.areFlashesSoftened);
        });
      });

      it.effect('moves the transport and leaves its rate as it is', () => {
        return Effect.gen(function* () {
          const { stage, stageControl } = yield* startedStage();
          const client = yield* clientOf(stage.endpoint);

          yield* stageControl.answerFlashWarning({
            areSoftened: false,
          });

          yield* runWhere(stageControl, isPlaying);

          yield* stageControl.setTransport({
            isPlaying: false,
            seconds: 16.25,
          });

          const held = yield* runWhere(stageControl, isHeld);
          const state = yield* client.state;

          assert.strictEqual(held.seconds, 16.25);
          assert.strictEqual(state.rate, 2);
        });
      });

      it.effect('holds the Show where the Stage has it, and plays it on from there, where no moment is named', () => {
        return Effect.gen(function* () {
          const { stage, stageControl } = yield* startedStage();
          const client = yield* clientOf(stage.endpoint);

          yield* stageControl.setTransport({
            isPlaying: true,
            seconds: 40,
          });
          yield* runWhere(stageControl, isPlaying);
          yield* stageControl.setTransport({
            isPlaying: false,
          });

          const held = yield* client.state;

          yield* stageControl.setTransport({
            isPlaying: true,
          });

          const playing = yield* runWhere(stageControl, isPlaying);

          assert.isFalse(held.isPlaying);
          assert.isAtLeast(held.seconds, 40);
          assert.isAtLeast(playing.seconds, held.seconds);
        });
      });

      it.effect('refuses a moment that is no number, and the Stage runs on', () => {
        return Effect.gen(function* () {
          const { stageControl } = yield* startedStage();

          const refused = yield* Effect.flip(
            stageControl.setTransport({
              isPlaying: true,
              seconds: Number.Number.NaN,
            }),
          );

          const run = yield* runWhere(stageControl, StageRun.guards.Running);

          assert.strictEqual(refused._tag, 'StageCommandRefused');
          assert.isDefined(refused.cause);
          assert.strictEqual(run.seconds, 2.5);
        });
      });

      it.effect('tells the moment of a playing Show as it moves on, a few times a second', () => {
        return Effect.gen(function* () {
          const { stageControl } = yield* startedStage();

          yield* stageControl.answerFlashWarning({
            areSoftened: false,
          });

          const told = yield* stageControl.changes.pipe(Stream.filter(isPlaying), Stream.take(5), Stream.runCollect);

          const steps = Array.zipWith(told, Array.drop(told, 1), (first, second) => {
            return second.seconds - first.seconds;
          });

          assert.isTrue(
            Array.every(steps, (step) => {
              return step >= 0.25 && step < 2;
            }),
            `the moment moved by ${Array.join(Array.map(steps, String), ', ')}`,
          );
        });
      });

      it.effect('refuses every command while no Stage runs', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();
          const stageControl = yield* controlAt(stage.endpoint);

          const transport = yield* Effect.flip(
            stageControl.setTransport({
              isPlaying: true,
              seconds: 0,
            }),
          );

          const answer = yield* Effect.flip(
            stageControl.answerFlashWarning({
              areSoftened: true,
            }),
          );

          assert.deepStrictEqual([transport._tag, answer._tag], ['StageCommandRefused', 'StageCommandRefused']);
          assert.isDefined(transport.cause);
          assert.isDefined(answer.cause);
        });
      });

      it.effect('does nothing where a Stage is starting or runs', () => {
        return Effect.gen(function* () {
          const other = yield* standIn();
          const { pid, stageControl } = yield* startedStage();

          yield* stageControl.start(other);
          yield* Effect.sleep(Duration.millis(500));

          const hasOtherRun = yield* other.hasRun;
          const isLeft = yield* isGroupLeft(pid);

          assert.isFalse(hasOtherRun);
          assert.isTrue(isLeft);
        });
      });

      it.effect('asks for no program where a Stage runs', () => {
        return Effect.gen(function* () {
          const asked = yield* Ref.make(0);
          const { stage, stageControl } = yield* startedStage();

          yield* stageControl.startGiven(Effect.as(Ref.update(asked, Number.increment), starterOf(stage)));
          const times = yield* Ref.get(asked);

          assert.strictEqual(times, 0);
        });
      });

      it.effect('asks for one program where it is started twice at once', () => {
        return Effect.gen(function* () {
          const asked = yield* Ref.make(0);

          const stage = yield* standIn({
            habit: 'silent',
          });

          const stageControl = yield* controlAt(stage.endpoint);
          const start = stageControl.startGiven(Effect.as(Ref.update(asked, Number.increment), starterOf(stage)));

          yield* Effect.all([start, start], {
            concurrency: 'unbounded',
          });
          const times = yield* Ref.get(asked);

          assert.strictEqual(times, 1);
        });
      });

      it.effect('stays stopped where no program is given', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();
          const stageControl = yield* controlAt(stage.endpoint);

          const refusal = yield* Effect.flip(stageControl.startGiven(Effect.fail('nothing is installed')));
          const run = yield* stageControl.changes.pipe(Stream.runHead);

          assert.strictEqual(refusal, 'nothing is installed');
          assert.deepStrictEqual(run, Option.some(StageRun.cases.Stopped.make({})));
        });
      });

      it.effect('has ended the process once it has stopped, and starts again', () => {
        return Effect.gen(function* () {
          const { pid, stage, stageControl } = yield* startedStage();

          yield* stageControl.stop;

          const isLeft = yield* isGroupLeft(pid);
          const run = yield* stageControl.changes.pipe(Stream.runHead);

          yield* stageControl.start(stage);

          const again = yield* runWhere(stageControl, StageRun.guards.Running);

          assert.isFalse(isLeft);
          assert.deepStrictEqual(run, Option.some(StageRun.cases.Stopped.make({})));
          assert.strictEqual(again.seconds, 2.5);
        });
      });

      it.effect('stops a Stage that is still starting', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'silent',
          });

          const stageControl = yield* controlAt(stage.endpoint);

          yield* stageControl.start(stage);
          const pid = yield* stage.pid;

          yield* stageControl.stop;
          yield* runWhere(stageControl, StageRun.guards.Stopped);

          const isLeft = yield* isGroupLeft(pid);

          assert.isFalse(isLeft);
        });
      });

      it.effect('ends a process by force that ignores the polite signal', () => {
        return Effect.gen(function* () {
          const { pid, stageControl } = yield* startedStage({
            habit: 'stubborn',
          });

          const [took] = yield* Effect.timed(stageControl.stop);
          const isLeft = yield* isGroupLeft(pid);

          assert.isTrue(Duration.isGreaterThanOrEqualTo(took, Duration.seconds(4)), `it was ended after ${Duration.format(took)}`);
          assert.isFalse(isLeft);
        });
      });

      it.effect('leaves no process once its scope has closed', () => {
        return Effect.gen(function* () {
          const scope = yield* Scope.make();
          const { pid } = yield* Scope.provide(startedStage(), scope);
          const wasLeft = yield* isGroupLeft(pid);

          yield* Scope.close(scope, Exit.void);

          const isLeft = yield* isGroupLeft(pid);

          assert.isTrue(wasLeft);
          assert.isFalse(isLeft);
        });
      });
    });
  },
);
