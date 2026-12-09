import { assert, describe, it } from '@effect/vitest';
import { Effect, Exit, Option, Ref, Result, Struct } from 'effect';

import { forkWorld, leaves, makeWorld, runExit, writeWorld } from '#tests/helpers/fake-world.ts';

describe('Fake world', () => {
  it.effect('cuts a run off right after its write, even a run that reads its own exit and goes on', () => {
    return Effect.gen(function* () {
      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          cutOffAfter: Option.some(1),
        });
      });

      const write = writeWorld(world, (state) => {
        return Result.succeed(leaves(state));
      });

      const exit = yield* write.pipe(Effect.exit, Effect.andThen(write), runExit(world));

      const state = yield* Ref.get(world.state);
      assert.isTrue(Exit.hasInterrupts(exit));
      assert.strictEqual(state.counters.writes, 1);
    });
  });

  it.effect('forks a world that starts where the original is and writes without changing it', () => {
    return Effect.gen(function* () {
      const original = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          defaultBranch: 'trunk',
        });
      });

      const fork = yield* forkWorld(original);
      yield* Ref.update(fork.state, (state) => {
        return Struct.assign(state, {
          defaultBranch: 'main',
        });
      });

      const forked = yield* Ref.get(fork.state);
      const kept = yield* Ref.get(original.state);
      assert.deepStrictEqual([forked.defaultBranch, kept.defaultBranch], ['main', 'trunk']);
    });
  });
});
