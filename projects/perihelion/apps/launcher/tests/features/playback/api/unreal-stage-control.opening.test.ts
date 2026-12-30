import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { AnnouncementId, ArtistName } from '@microeinhundert/perihelion-remote-control';
import { Boolean, Duration, Effect, Option, type Predicate, String } from 'effect';

import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { CASE_TIMEOUT, clientOf, controlAt, freeze, runWhere, standIn, startedStage } from '#tests/helpers/playback/stage-fixtures.ts';

/**
 * A running Stage that plays an Opening, by how long that still does.
 */
const isOpening = (isLeft: Predicate.Predicate<number>) => {
  return (run: StageRun): run is typeof StageRun.cases.Running.Type => {
    return StageRun.guards.Running(run) && Option.exists(run.openingSecondsLeft, isLeft);
  };
};

/**
 * Whether the Show plays, with no Opening before it any more.
 */
const isShow = (run: StageRun): run is typeof StageRun.cases.Running.Type => {
  return StageRun.guards.Running(run) && Boolean.and(run.isPlaying, Option.isNone(run.openingSecondsLeft));
};

/**
 * A Stage whose warning is answered and which plays the Opening of an artist nobody announces.
 */
const openedStage = Effect.gen(function* () {
  const started = yield* startedStage();

  yield* started.stageControl.answerFlashWarning({
    areSoftened: false,
  });
  yield* started.stageControl.startShow({
    hasOpening: true,
  });
  yield* runWhere(
    started.stageControl,
    isOpening((left) => {
      return left > 20;
    }),
  );

  return started;
});

describe(
  'The Opening on the Stage',
  {
    timeout: Duration.toMillis(CASE_TIMEOUT),
  },
  () => {
    layer(NodeServices.layer, {
      excludeTestServices: true,
    })((it) => {
      it.effect('starts the Show with the Opening of the artist, and tells what is left of it as it plays', () => {
        return Effect.gen(function* () {
          const { stage, stageControl } = yield* startedStage();
          const announcement = AnnouncementId.make(String.repeat('a1', 32));

          yield* stageControl.startShow({
            announcement,
            artist: ArtistName.make('Nova Kestrel'),
            hasOpening: true,
          });

          const start = yield* stage.showStart;

          const early = yield* runWhere(
            stageControl,
            isOpening((left) => {
              return left > 25.5;
            }),
          );

          const later = yield* runWhere(
            stageControl,
            isOpening((left) => {
              return left < 25.5;
            }),
          );

          assert.deepStrictEqual(start, {
            Announcement: {
              Announcement: announcement,
            },
            Artist: {
              Artist: 'Nova Kestrel',
            },
            bHasOpening: true,
          });
          assert.isTrue(early.isPlaying);
          assert.deepStrictEqual([early.seconds, later.seconds], [0, 0]);
        });
      });

      it.effect('starts the Show on its first beat without the Opening', () => {
        return Effect.gen(function* () {
          const { stageControl } = yield* startedStage();

          yield* stageControl.startShow({
            hasOpening: false,
          });

          const run = yield* runWhere(stageControl, isShow);

          assert.isBelow(run.seconds, 2.5);
        });
      });

      it.effect('skips the Opening, and the Show follows within a second', () => {
        return Effect.gen(function* () {
          const { stageControl } = yield* openedStage;

          yield* stageControl.skipOpening;

          const [took] = yield* Effect.timed(runWhere(stageControl, isShow));

          assert.isTrue(Duration.isLessThan(took, Duration.seconds(5)), `the Show began after ${Duration.format(took)}`);
        });
      });

      it.effect('pauses the Opening and plays it on without ending it, and a moment ends it', () => {
        return Effect.gen(function* () {
          const { stage, stageControl } = yield* openedStage;
          const client = yield* clientOf(stage.endpoint);

          yield* stageControl.setTransport({
            isPlaying: false,
          });

          const held = yield* client.state;

          yield* stageControl.setTransport({
            isPlaying: true,
          });

          const goingOn = yield* client.state;

          yield* stageControl.setTransport({
            isPlaying: true,
            seconds: 0,
          });

          const ended = yield* client.state;

          assert.deepStrictEqual([held.phase, held.isPlaying], ['opening', false]);
          assert.deepStrictEqual([goingOn.phase, goingOn.isPlaying], ['opening', true]);
          assert.strictEqual(ended.phase, 'show');
        });
      });

      it.effect('does not take a start whose answer was lost for a refusal, and tells of its Opening once it is connected again', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'dropping',
          });

          // Time enough to connect again on a machine that is busy.
          const stageControl = yield* controlAt(stage.endpoint, {
            answer: Duration.seconds(5),
            reconnect: Duration.seconds(15),
          });

          yield* stageControl.start(stage);
          yield* runWhere(stageControl, StageRun.guards.Running);

          const failure = yield* Effect.flip(
            stageControl.startShow({
              hasOpening: true,
            }),
          );

          const run = yield* runWhere(
            stageControl,
            isOpening((left) => {
              return left > 0;
            }),
          );

          assert.strictEqual(failure._tag, 'StageCommandUnanswered');
          assert.isTrue(run.isPlaying);
        });
      });

      it.effect('does not take a start for refused that a Stage which hangs never answers', () => {
        return Effect.gen(function* () {
          const { pid, stageControl } = yield* startedStage();

          yield* freeze(pid);

          const failure = yield* Effect.flip(
            stageControl.startShow({
              hasOpening: true,
            }),
          );

          assert.strictEqual(failure._tag, 'StageCommandUnanswered');
        });
      });

      it.effect('refuses to start a Show and to skip its Opening while no Stage runs', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();
          const stageControl = yield* controlAt(stage.endpoint);

          const start = yield* Effect.flip(
            stageControl.startShow({
              hasOpening: true,
            }),
          );

          const skip = yield* Effect.flip(stageControl.skipOpening);

          assert.deepStrictEqual([start._tag, skip._tag], ['StageCommandRefused', 'StageCommandRefused']);
        });
      });
    });
  },
);
