import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, Function, Number, Option, pipe, Predicate, Ref, Schedule, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { signalProcess } from '#src/shared/lib/signal-process.ts';
import { streamProcessLines } from '#src/shared/lib/stream-process-lines.ts';

/**
 * A Node child that runs a script, with no standard input.
 */
const node = (script: string) => {
  return ChildProcess.make('node', ['-e', script], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('streamProcessLines', (it) => {
  it.effect('hands over the id of a process that is still running, before it ends', () => {
    return Effect.gen(function* () {
      const handed = yield* Ref.make<readonly number[]>([]);

      // As text, since the console colours a number where the environment forces colours.
      const lines = yield* streamProcessLines(node('console.log(String(process.pid)); setInterval(() => {}, 1000);'), (pid) => {
        return Ref.update(handed, Array.append(pid));
      }).pipe(Stream.take(1), Stream.runCollect);

      const [pid] = yield* Ref.get(handed);

      assert.deepStrictEqual(Array.map(lines, Number.parse), [Option.some(pid)]);
    });
  });

  it.effect('hands over an id whose group can be signalled while the process runs', () => {
    return Effect.gen(function* () {
      const outcomes = yield* Ref.make<readonly string[]>([]);

      yield* streamProcessLines(node("console.log('up'); setInterval(() => {}, 1000);"), (pid) => {
        return Effect.gen(function* () {
          const outcome = yield* signalProcess({
            group: true,
            id: pid,
            signal: 'probe',
          });

          yield* Ref.update(outcomes, Array.append(outcome));
        });
      }).pipe(Stream.take(1), Stream.runDrain);

      const recorded = yield* Ref.get(outcomes);

      assert.deepStrictEqual(recorded, ['delivered']);
    });
  });

  it.effect('yields the lines of both outputs', () => {
    return Effect.gen(function* () {
      const lines = yield* streamProcessLines(node("console.log('out'); console.error('err');"), Function.constant(Effect.void)).pipe(Stream.runCollect);

      assert.deepStrictEqual(Array.sort(lines, String.Order), ['err', 'out']);
    });
  });

  it.effect('fails with the failure of the hand-over and stops the process', () => {
    return Effect.gen(function* () {
      const handed = yield* Ref.make<readonly number[]>([]);

      const failure = yield* streamProcessLines(node('setInterval(() => {}, 1000);'), (pid) => {
        return Ref.update(handed, Array.append(pid)).pipe(Effect.andThen(Effect.fail('not recorded')));
      }).pipe(Stream.runDrain, Effect.flip);

      const pids = yield* Ref.get(handed);

      const outcomes = yield* Effect.forEach(
        pids,
        (pid) => {
          return signalProcess({
            group: true,
            id: pid,
            signal: 'probe',
          }).pipe(
            Effect.repeat({
              schedule: Schedule.spaced(Duration.millis(50)),
              until: (probed) => {
                return probed === 'gone';
              },
            }),
            Effect.timeout(Duration.seconds(5)),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.strictEqual(failure, 'not recorded');
      assert.deepStrictEqual(outcomes, ['gone']);
    });
  });

  it.effect('dies for a command that does not lead its own group, before it starts one', () => {
    return Effect.gen(function* () {
      const handed = yield* Ref.make<readonly number[]>([]);

      const command = ChildProcess.make('node', ['-e', 'setInterval(() => {}, 1000);'], {
        detached: false,
        forceKillAfter: PROCESS_GRACE,
        stdin: 'ignore',
      });

      const defect = yield* streamProcessLines(command, (pid) => {
        return Ref.update(handed, Array.append(pid));
      }).pipe(Stream.runDrain, Effect.catchDefect(Effect.succeed));

      const recorded = yield* Ref.get(handed);

      assert.deepStrictEqual(recorded, []);
      assert.isTrue(Predicate.isString(defect) && pipe(defect, String.includes('detached: false')));
    });
  });
});
