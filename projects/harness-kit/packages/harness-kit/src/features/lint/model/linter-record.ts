import { Function, Option, Schema, Struct } from 'effect';

import { type BlockAnswer, blockAnswer, MAX_BLOCKS } from '#src/features/session/model/stop-blocks.ts';

/**
 * What a session remembers of a linter that objected at its last stop: how many times in a row it objected to a new
 * state, and the fingerprint of the last of them (`linterState`).
 */
const LinterRecordSchema = Schema.Struct({
  blocks: Schema.Int,
  state: Schema.String,
});

/**
 * What a session remembers of a linter.
 */
export type LinterRecord = typeof LinterRecordSchema.Type;

/**
 * Reads a linter's record from its text; none for text that is no record.
 */
export const decodeLinterRecord = Schema.decodeOption(Schema.fromJsonString(LinterRecordSchema));

/**
 * Writes a linter's record as text.
 */
export const encodeLinterRecord = Schema.encodeEffect(Schema.fromJsonString(LinterRecordSchema));

/**
 * What a linter that objects does to the stop: what a new state does (`blockAnswer`), or `repeats` the state it last
 * blocked for, which holds no turn a second time.
 */
export type LinterAnswer = 'repeats' | BlockAnswer;

/**
 * What a linter that objects does to the stop, and what the session remembers of it from then on.
 */
interface CountedLinter {
  readonly answer: LinterAnswer;
  readonly record: LinterRecord;
}

/**
 * Counts a linter that objects to the state of the given fingerprint, by what the session remembers of it: a new state
 * is one more block in a row, the one it last objected to none.
 */
export const countLinter = (before: Option.Option<LinterRecord>, state: string): CountedLinter => {
  if (Option.isSome(before) && before.value.state === state) {
    return {
      answer: before.value.blocks > MAX_BLOCKS ? 'lets-go' : 'repeats',
      record: before.value,
    };
  }

  const blocks = Option.match(before, {
    onNone: Function.constant(0),
    onSome: Struct.get('blocks'),
  });

  return {
    answer: blockAnswer(blocks),
    record: {
      blocks: blocks + 1,
      state,
    },
  };
};
