import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { CHECK_TIMEOUT, modelCheck } from '#tests/helpers/model-check.ts';

/**
 * The model of the saves of one generation.
 */
const MODEL = 'GenerationSaves.tla';

layer(NodeServices.layer)('The generation saves model', (it) => {
  it.effect(
    'every interleaving of two checks, a deletion that may time out and be repeated and an erasure keeps a result and a deletion final, lets a failure give way only to a downloaded result, keeps an erased record gone, an original stored only for a finished generation and a ready generation’s original in place, and removes the original of a failed save only after a read confirms its record is gone',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'GenerationSaves.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a save that inserts where no record exists writes the record again after the erasure (the save only updates)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'GenerationSavesBuggyUpsert.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant ErasedStaysGone is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a save guarded by the tombstone alone lets late progress replace a stored result (the transition table is needed)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'GenerationSavesBuggyUnguarded.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant ReadyIsFinal is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a save that lets only a deletion follow a failure discards the result a download in flight brought (a result follows a failure)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'GenerationSavesBuggyFailedFinal.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant ResultKept is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a check whose save failed that removes its original whatever record stands deletes the file of a result another check made ready (the record is read again first)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'GenerationSavesBuggyPurge.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant ReadyHasFile is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a check whose save failed that removes its original unless the record read again is ready deletes the file of a result a concurrent check saves next (only a confirmed absence removes it)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'GenerationSavesBuggyPurgeNotReady.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant ReadyHasFile is violated');
      });
    },
    CHECK_TIMEOUT,
  );
});
