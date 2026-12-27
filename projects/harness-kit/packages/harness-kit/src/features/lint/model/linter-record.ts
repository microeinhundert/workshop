import { Function, Option, pipe, Schema, Struct } from 'effect';

import { type BlockAnswer, blockAnswer, MAX_BLOCKS } from '#src/features/session/model/stop-blocks.ts';

/**
 * What a session remembers of a linter, by how it ended when it last ran:
 *
 * - `Failed`: how many times in a row it objected to a new state, and the fingerprint of the last of them
 *   (`linterState`).
 * - `Passed`: the fingerprint of what it passed on (`lintedSubject`).
 */
const LinterRecordSchema = Schema.TaggedUnion({
  Failed: {
    blocks: Schema.Int,
    state: Schema.String,
  },
  Passed: {
    subject: Schema.String,
  },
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
 * The record of a linter that passed on what the given fingerprint stands for.
 */
export const passedOn = (subject: string): LinterRecord => {
  return LinterRecordSchema.cases.Passed.make({
    subject,
  });
};

/**
 * Whether a linter need not run on what the given fingerprint stands for: it passed on just that when it last ran.
 */
export const hasPassed = (record: Option.Option<LinterRecord>, subject: string) => {
  return pipe(record, Option.filter(LinterRecordSchema.guards.Passed), Option.map(Struct.get('subject')), Option.contains(subject));
};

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
  const failed = Option.filter(before, LinterRecordSchema.guards.Failed);

  if (Option.isSome(failed) && failed.value.state === state) {
    return {
      answer: failed.value.blocks > MAX_BLOCKS ? 'lets-go' : 'repeats',
      record: failed.value,
    };
  }

  const blocks = Option.match(failed, {
    onNone: Function.constant(0),
    onSome: Struct.get('blocks'),
  });

  return {
    answer: blockAnswer(blocks),
    record: LinterRecordSchema.cases.Failed.make({
      blocks: blocks + 1,
      state,
    }),
  };
};
