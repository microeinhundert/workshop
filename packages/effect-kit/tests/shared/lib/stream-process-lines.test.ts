import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Number, Option, Ref, Stream, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { signalProcess } from '#src/shared/lib/signal-process.ts';
import { streamProcessLines } from '#src/shared/lib/stream-process-lines.ts';

/**
 * How long a child gets to stop when its run is interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * A Node child that runs a script, with no standard input.
 */
const node = (script: string) => {
  return ChildProcess.make('node', ['-e', script], {
    forceKillAfter: SHUTDOWN_GRACE,
    stdin: 'ignore',
  });
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('streamProcessLines', (it) => {
  it.effect('hands over the id of a process that is still running, before it ends', () => {
    return Effect.gen(function* () {
      const handed = yield* Ref.make<readonly number[]>([]);

      const lines = yield* streamProcessLines(node('console.log(process.pid); setInterval(() => {}, 1000);'), (pid) => {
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
      const lines = yield* streamProcessLines(node("console.log('out'); console.error('err');"), () => {
        return Effect.void;
      }).pipe(Stream.runCollect);

      assert.deepStrictEqual(Array.sort(lines, String.Order), ['err', 'out']);
    });
  });

  it.effect('fails with the failure of the hand-over', () => {
    return Effect.gen(function* () {
      const failure = yield* streamProcessLines(node('setInterval(() => {}, 1000);'), () => {
        return Effect.fail('not recorded');
      }).pipe(Stream.runDrain, Effect.flip);

      assert.strictEqual(failure, 'not recorded');
    });
  });
});
