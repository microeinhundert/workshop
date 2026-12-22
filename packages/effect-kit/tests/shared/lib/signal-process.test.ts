import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Boolean, Deferred, Duration, Effect, Function, Number, Option, Schedule, Stream } from 'effect';
import { ChildProcess } from 'effect/process';

import { ownProcessId } from '#src/shared/lib/own-process-id.ts';
import { signalProcess } from '#src/shared/lib/signal-process.ts';
import { streamProcessLines } from '#src/shared/lib/stream-process-lines.ts';

/**
 * How long a signalled process or a starting group may take to be gone or to report.
 */
const GONE_WITHIN = Duration.seconds(5);

/**
 * The id of a process that is gone: above the largest id Linux hands out, so no process has it.
 */
const GONE_ID = 2_147_483_000;

/**
 * A shell that starts a grandchild, prints its id and waits: a leader of a group with a member, as a dev server is.
 */
const groupLeader = ChildProcess.make('sh', ['-c', 'sleep 300 & echo $!; wait'], {
  forceKillAfter: PROCESS_GRACE,
  stdin: 'ignore',
});

/**
 * Starts the group leader for the calling scope and returns its id with its grandchild's.
 */
const startedGroup = Effect.fnUntraced(function* () {
  const leader = yield* Deferred.make<number>();
  const grandchild = yield* Deferred.make<number>();

  const lines = streamProcessLines(groupLeader, (pid) => {
    return Deferred.succeed(leader, pid);
  }).pipe(
    Stream.runForEach((line) => {
      return Deferred.succeed(grandchild, Option.getOrElse(Number.parse(line), Function.constant(0)));
    }),
    Effect.ignore,
  );

  yield* Effect.forkScoped(lines);

  return {
    grandchild: yield* Deferred.await(grandchild).pipe(Effect.timeout(GONE_WITHIN)),
    leader: yield* Deferred.await(leader),
  };
});

/**
 * Completes once the process or group is gone, fails when it is still there after the limit.
 */
const goneWithin = (id: number, group: boolean) => {
  return signalProcess({
    group,
    id,
    signal: 'probe',
  }).pipe(
    Effect.map((outcome) => {
      return outcome !== 'gone';
    }),
    Effect.filterOrFail(Boolean.not, Function.constant('alive')),
    Effect.retry(Schedule.spaced(Duration.millis(50))),
    Effect.timeout(GONE_WITHIN),
  );
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('signalProcess', (it) => {
  it.effect('kills the leader of a group and its members with one signal to the group', () => {
    return Effect.gen(function* () {
      const { grandchild, leader } = yield* startedGroup();

      const outcome = yield* signalProcess({
        group: true,
        id: leader,
        signal: 'SIGKILL',
      });

      assert.strictEqual(outcome, 'delivered');
      yield* goneWithin(grandchild, false);
      yield* goneWithin(leader, true);
    });
  });

  it.effect('signals only the process itself when no group is meant', () => {
    return Effect.gen(function* () {
      const { grandchild, leader } = yield* startedGroup();

      yield* signalProcess({
        group: false,
        id: leader,
        signal: 'SIGKILL',
      });

      yield* goneWithin(leader, false);

      const member = yield* signalProcess({
        group: false,
        id: grandchild,
        signal: 'probe',
      });

      assert.strictEqual(member, 'delivered');
    });
  });

  it.effect('finds a live process and a live group with the probe, which sends nothing', () => {
    return Effect.gen(function* () {
      const { leader } = yield* startedGroup();
      const own = yield* ownProcessId;

      const process = yield* signalProcess({
        group: false,
        id: own,
        signal: 'probe',
      });

      const group = yield* signalProcess({
        group: true,
        id: leader,
        signal: 'probe',
      });

      assert.strictEqual(process, 'delivered');
      assert.strictEqual(group, 'delivered');
    });
  });

  // Only ever the probe, which sends nothing, since the system would take each of these ids for other processes.
  it.effect.each([
    {
      group: true,
      id: 1,
      meant: 'every process of the person',
    },
    {
      group: true,
      id: 0,
      meant: 'the group of the caller',
    },
    {
      group: true,
      id: -5,
      meant: 'another process alone',
    },
    {
      group: false,
      id: 0,
      meant: 'the group of the caller',
    },
    {
      group: false,
      id: -1,
      meant: 'every process of the person',
    },
    {
      group: false,
      id: 1.5,
      meant: 'no process',
    },
    {
      group: false,
      id: globalThis.Number.NaN,
      meant: 'no process',
    },
    {
      group: true,
      id: globalThis.Number.POSITIVE_INFINITY,
      meant: 'no process',
    },
  ])('refuses the id $id (a group: $group), by which the system means $meant', ({ group, id }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        signalProcess({
          group,
          id,
          signal: 'probe',
        }),
      );

      assert.strictEqual(failure._tag, 'ProcessIdRefused');
      // Deep, since `NaN` strictly equals nothing.
      assert.deepStrictEqual(failure.id, id);
      assert.include(failure.message, `${id}`);
    });
  });

  it.effect('says gone for a process and a group that do not exist', () => {
    return Effect.gen(function* () {
      const process = yield* signalProcess({
        group: false,
        id: GONE_ID,
        signal: 'probe',
      });

      const group = yield* signalProcess({
        group: true,
        id: GONE_ID,
        signal: 'SIGKILL',
      });

      assert.strictEqual(process, 'gone');
      assert.strictEqual(group, 'gone');
    });
  });
});
