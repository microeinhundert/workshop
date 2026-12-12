import { assert, describe, layer } from '@effect/vitest';
import { Effect, Runtime } from 'effect';
import { TestConsole } from 'effect/testing';

import { NoVerdict } from '#src/shared/lib/answer-failures.ts';
import { answering, AnswerRecord, failWithoutAnswer } from '#src/shared/lib/answer-record.ts';

describe('The answer record', () => {
  // A test console per case, so each reads only what its own run printed.
  layer(AnswerRecord.layer, {
    buildPerTest: true,
  })('in a run', (it) => {
    it.effect('fails with NoVerdict while nothing was answered, naming the built-in flags on standard error', () => {
      return Effect.gen(function* () {
        const answerRecord = yield* AnswerRecord;
        const failure = yield* Effect.flip(answerRecord.checkAnswered);
        const errorLines = yield* TestConsole.errorLines;

        assert.instanceOf(failure, NoVerdict);
        assert.deepStrictEqual(errorLines, [failure.message]);
        assert.include(failure.message, '--help');
      });
    });

    it.effect('passes once a verdict was recorded', () => {
      return Effect.gen(function* () {
        const answerRecord = yield* AnswerRecord;

        yield* answerRecord.record;
        yield* answerRecord.checkAnswered;
      });
    });

    it.effect('fails a command line whose handler never ran', () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.void.pipe(failWithoutAnswer, Effect.flip);

        assert.instanceOf(failure, NoVerdict);
      });
    });

    it.effect('passes a command line whose handler answered, with what it returned', () => {
      return Effect.gen(function* () {
        const value = yield* Effect.succeed('passed').pipe(answering, failWithoutAnswer);

        assert.strictEqual(value, 'passed');
      });
    });

    it.effect("keeps a handler's own failure, which is its answer", () => {
      return Effect.gen(function* () {
        const failure = yield* Effect.fail('refused').pipe(answering, failWithoutAnswer, Effect.flip);

        assert.strictEqual(failure, 'refused');
      });
    });

    it.effect('gives the failure the exit code 2, its report left to the message the record printed', () => {
      return Effect.sync(() => {
        const failure = NoVerdict.make({
          message: 'no verdict',
        });

        assert.strictEqual(failure[Runtime.errorExitCode], 2);
        assert.isFalse(failure[Runtime.errorReported]);
      });
    });
  });
});
