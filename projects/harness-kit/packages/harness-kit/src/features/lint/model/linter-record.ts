import { Function, Option, pipe, type Predicate, Schema, Struct } from 'effect';

import { type BlockAnswer, blockAnswer, MAX_BLOCKS } from '#src/features/session/model/stop-blocks.ts';

/**
 * What a session remembers of a linter, by how it ended when it last ran:
 *
 * - `Failed`: how many times in a row it objected to a new state,
 *   and the fingerprint of the last of them (`linterState`).
 * - `Passed`: the fingerprint of what it passed on (`lintedSubject`).
 * - `Unfinished`: the same as `Failed` for one that was ended because the time was up, which
 *   runs after the others at the next stop, so that it does not take their time again.
 */
const LinterRecordSchema = Schema.TaggedUnion({
  Failed: {
    blocks: Schema.Int,
    state: Schema.String,
  },
  Passed: {
    subject: Schema.String,
  },
  Unfinished: {
    blocks: Schema.Int,
    state: Schema.String,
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
 * Whether a linter was ended because the time was up when it last ran.
 */
export const hasRunOutOfTime: Predicate.Predicate<Option.Option<LinterRecord>> = Option.exists(LinterRecordSchema.guards.Unfinished);

/**
 * What a linter that objects does to the stop: what a new state does (`blockAnswer`), or `repeats` the state it last
 * objected to, which holds no turn a second time, or is only noted (`notes`), since it holds no turn at all.
 */
export type LinterAnswer = 'notes' | 'repeats' | BlockAnswer;

/**
 * What a linter objects to at a stop.
 */
interface LinterObjection {
  /**
   * Whether it holds the turn: one that only could not finish does not where the Policy fails open.
   */
  readonly holds: boolean;
  /**
   * Whether it was ended because the time was up.
   */
  readonly isUnfinished: boolean;
  /**
   * The fingerprint of the state it objects to (`linterState`).
   */
  readonly state: string;
}

/**
 * What a linter that objects does to the stop, and what the session remembers of it from then on.
 */
interface CountedLinter {
  readonly answer: LinterAnswer;
  readonly record: LinterRecord;
}

/**
 * The record of a linter that objects, after the given number of blocks in a row.
 */
const objectedRecord = ({ isUnfinished, state }: LinterObjection, blocks: number): LinterRecord => {
  const { Failed, Unfinished } = LinterRecordSchema.cases;

  const fields = {
    blocks,
    state,
  };

  if (isUnfinished) {
    return Unfinished.make(fields);
  }

  return Failed.make(fields);
};

/**
 * Counts what a linter objects to by what the session remembers of it: a new state
 * that holds the turn is one more block in a row, the one it last objected to none.
 */
export const countLinter = (before: Option.Option<LinterRecord>, objection: LinterObjection): CountedLinter => {
  const objected = Option.filter(before, LinterRecordSchema.isAnyOf(['Failed', 'Unfinished']));

  if (Option.isSome(objected) && objected.value.state === objection.state) {
    return {
      answer: objected.value.blocks > MAX_BLOCKS ? 'lets-go' : 'repeats',
      record: objected.value,
    };
  }

  const blocks = Option.match(objected, {
    onNone: Function.constant(0),
    onSome: Struct.get('blocks'),
  });

  if (!objection.holds) {
    return {
      answer: 'notes',
      record: objectedRecord(objection, blocks),
    };
  }

  return {
    answer: blockAnswer(blocks),
    record: objectedRecord(objection, blocks + 1),
  };
};
