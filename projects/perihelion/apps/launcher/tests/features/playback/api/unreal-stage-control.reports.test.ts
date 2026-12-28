import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { ArtistName } from '@microeinhundert/perihelion-remote-control';
import * as Sentry from '@microeinhundert/sentry';
import { Array, Duration, Effect, Function, Layer, Option, Redacted, Stream } from 'effect';

import { StageEnvironment } from '#src/features/playback/model/stage-environment.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { withoutTraces } from '#src/shared/lib/launcher-trace.ts';
import { CASE_TIMEOUT, controlAt, freeze, runWhere, standIn, startedStage } from '#tests/helpers/playback/stage-fixtures.ts';
import { failuresIn, recordedSentry, traceIdsIn, tracesIn } from '#tests/helpers/recorded-sentry.ts';

/**
 * Runs the Launcher's part of a test as the Launcher does, with everything it traces sent to a stand-in for Sentry:
 * gives what was sent.
 */
const tracesOf = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
  const { clientLayer, sent } = yield* recordedSentry;

  const reportsLayer = Sentry.layer({
    dsn: Redacted.make('https://launcher@sentry.test/1'),
    tracesSampleRate: 1,
  });

  yield* effect.pipe(withoutTraces, provideBuilt(Layer.provide(reportsLayer, clientLayer)));

  return yield* sent;
});

describe(
  'What the control of the Stage reports',
  {
    timeout: Duration.toMillis(CASE_TIMEOUT),
  },
  () => {
    layer(NodeServices.layer, {
      excludeTestServices: true,
    })((it) => {
      it.effect('starts the Stage with what it is given, and never with what the Launcher itself was started with', () => {
        return Effect.gen(function* () {
          const { stage } = yield* startedStage();
          const variables = yield* stage.reportVariables;

          assert.deepStrictEqual(variables, []);
        });
      });

      it.effect('gives the Stage the trace of its start', () => {
        return Effect.gen(function* () {
          const traced = Effect.map(Sentry.traceHeaders, (headers) => {
            return {
              SENTRY_TRACE: Option.match(headers, {
                onNone: Function.constant('none'),
                onSome: ({ sentryTrace }) => {
                  return sentryTrace;
                },
              }),
            };
          });

          const stage = yield* standIn();

          const sent = yield* tracesOf(
            Effect.gen(function* () {
              const stageControl = yield* controlAt(stage.endpoint);

              yield* stageControl.start(stage);
              yield* runWhere(stageControl, StageRun.guards.Running);
            }).pipe(Effect.provideService(StageEnvironment, Function.constant(traced)), Effect.scoped),
          );

          const [variable] = yield* stage.reportVariables;
          const traceId = Option.fromUndefinedOr(/^SENTRY_TRACE=([\da-f]{32})-[\da-f]{16}-1$/u.exec(variable ?? '')?.[1]);

          assert.isTrue(Option.isSome(traceId), variable);
          assert.include(sent, `"trace_id":"${Option.getOrThrow(traceId)}"`);
        });
      });

      it.effect('traces a start until the Stage answers and each command, and nothing of what follows it', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();

          const sent = yield* tracesOf(
            Effect.gen(function* () {
              const stageControl = yield* controlAt(stage.endpoint);

              yield* stageControl.start(stage);
              yield* runWhere(stageControl, StageRun.guards.Running);
              yield* stageControl.answerFlashWarning({
                areSoftened: true,
              });
              yield* stageControl.setTransport({
                isPlaying: true,
                seconds: 3,
              });
              // Longer than a few looks after the Stage, each of which asks it for a value.
              yield* stageControl.changes.pipe(Stream.interruptWhen(Effect.sleep(Duration.seconds(1))), Stream.runDrain);
              yield* stageControl.stop;
            }).pipe(Effect.scoped),
          );

          assert.deepStrictEqual(tracesIn(sent), ['stage.start', 'show.flash_warning', 'show.transport', 'stage.stop']);
          assert.notInclude(sent, 'ControlSource');
        });
      });

      it.effect('traces the start of a Show and the skip of its Opening, taken or refused, and never whose Show it is', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn();

          const start = {
            artist: ArtistName.make('Nova Kestrel'),
            hasOpening: true,
          };

          const sent = yield* tracesOf(
            Effect.gen(function* () {
              const stageControl = yield* controlAt(stage.endpoint);

              yield* Effect.flip(stageControl.startShow(start));
              yield* stageControl.start(stage);
              yield* runWhere(stageControl, StageRun.guards.Running);
              yield* stageControl.startShow(start);
              yield* stageControl.skipOpening;
            }).pipe(Effect.scoped),
          );

          assert.deepStrictEqual(tracesIn(sent), ['show.start', 'stage.start', 'show.start', 'show.skip_opening']);
          assert.notInclude(sent, 'Kestrel');
        });
      });

      it.effect('ends the trace of a start that comes to nothing as failed', () => {
        return Effect.gen(function* () {
          const sent = yield* tracesOf(
            Effect.gen(function* () {
              const stageControl = yield* controlAt((yield* standIn()).endpoint);

              yield* stageControl.start({
                executable: '/no/such/stage',
                version: '1.4.0',
              });
              yield* runWhere(stageControl, StageRun.guards.Lost);
            }).pipe(Effect.scoped),
          );

          assert.include(sent, '"transaction":"stage.start"');
          assert.include(sent, '"status":"internal_error"');
          assert.deepStrictEqual(failuresIn(sent), []);
        });
      });

      it.effect('reports a Stage that never gets ready as one error, in the trace of its start', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'silent',
          });

          const sent = yield* tracesOf(
            Effect.gen(function* () {
              const stageControl = yield* controlAt(stage.endpoint, {
                start: Duration.seconds(4),
              });

              yield* stageControl.start(stage);
              yield* runWhere(stageControl, StageRun.guards.Lost);
            }).pipe(Effect.scoped),
          );

          const expected = Array.map(traceIdsIn(sent), (traceId) => {
            return {
              traceId,
              type: 'StageNeverReady',
              value: 'The Stage did not get ready within 4s of its start.',
            };
          });

          assert.deepStrictEqual(tracesIn(sent), ['stage.start']);
          assert.deepStrictEqual(failuresIn(sent), expected);
          assert.include(sent, '"status":"internal_error"');
        });
      });

      it.effect('reports no error of a Stage that is closed before it got ready', () => {
        return Effect.gen(function* () {
          const stage = yield* standIn({
            habit: 'silent',
          });

          const sent = yield* tracesOf(
            Effect.gen(function* () {
              const stageControl = yield* controlAt(stage.endpoint);

              yield* stageControl.start(stage);
              yield* stage.pid;
              yield* stageControl.stop;
            }).pipe(Effect.scoped),
          );

          assert.deepStrictEqual(tracesIn(sent), ['stage.start', 'stage.stop']);
          assert.deepStrictEqual(failuresIn(sent), []);
        });
      });

      it.effect('reports no error of a Stage that ran and fell silent', () => {
        return Effect.gen(function* () {
          const sent = yield* tracesOf(
            Effect.gen(function* () {
              const { pid, stageControl } = yield* startedStage();

              yield* freeze(pid);
              yield* runWhere(stageControl, StageRun.guards.Lost);
            }).pipe(Effect.scoped),
          );

          assert.deepStrictEqual(failuresIn(sent), []);
        });
      });
    });
  },
);
