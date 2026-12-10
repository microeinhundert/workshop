import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { AnswerRecord } from '#src/shared/api/answer-record.ts';
import { NoVerdict } from '#src/shared/model/gate-failures.ts';

// A record per case, so no case sees another's answer.
layer(AnswerRecord.layer, {
  buildPerTest: true,
})('The answer record', (it) => {
  it.effect('fails with NoVerdict while nothing was answered', () => {
    return Effect.gen(function* () {
      const answerRecord = yield* AnswerRecord;
      const failure = yield* Effect.flip(answerRecord.checkAnswered);

      assert.instanceOf(failure, NoVerdict);
    });
  });

  it.effect('passes once a verdict was recorded', () => {
    return Effect.gen(function* () {
      const answerRecord = yield* AnswerRecord;

      yield* answerRecord.record;
      yield* answerRecord.checkAnswered;
    });
  });
});
