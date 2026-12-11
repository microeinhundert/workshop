import { Console, Effect } from 'effect';

import { AnswerRecord } from '#src/shared/api/answer-record.ts';

/**
 * Prints a command's answer on standard output and records that a verdict was answered, for a command that answers yes
 * with more than `passed` (exit code 0).
 */
export const answerWithText = Effect.fn('answerWithText')(function* (text: string) {
  const answerRecord = yield* AnswerRecord;

  yield* Console.log(text);
  yield* answerRecord.record;
});
