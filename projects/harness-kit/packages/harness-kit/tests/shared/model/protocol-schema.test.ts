import { assert, describe, it } from '@effect/vitest';
import { Record, Schema } from 'effect';

import { ReviewThreadSchema } from '#src/features/forge/model/forge-records.ts';
import { IssueDetailsSchema, PersonSchema } from '#src/features/tracker/model/tracker-records.ts';
import { standaloneSchema } from '#src/shared/model/protocol-schema.ts';

/**
 * The names of the definitions a message's standalone JSON Schema carries.
 */
const definitionNames = (message: Schema.Top) => {
  return Record.keys(standaloneSchema(message).$defs);
};

describe('standaloneSchema', () => {
  it('defines an identified record that is a transformation under its encoded name where a message holds it directly', () => {
    assert.deepStrictEqual(
      definitionNames(
        Schema.Struct({
          person: PersonSchema,
        }),
      ),
      ['PersonEncoded'],
    );
  });

  it('inlines such a record inside an encodeKeys record, as Effect 4.1.6 builds its encoded side with toEncoded', () => {
    assert.deepStrictEqual(
      definitionNames(
        Schema.Struct({
          issue: IssueDetailsSchema,
        }),
      ),
      ['IssueLink', 'IssueStatus', 'IssueType', 'IssueDetailsEncoded'],
    );
  });

  it('names a second copy of an identified record with a suffix, as Effect 4.1.6 numbers two ASTs of one identifier', () => {
    assert.deepStrictEqual(
      definitionNames(
        Schema.Struct({
          direct: ReviewThreadSchema,
          keyed: Schema.Struct({
            thread: ReviewThreadSchema,
            threadCount: Schema.Int,
          }).pipe(
            Schema.encodeKeys({
              threadCount: 'thread_count',
            }),
          ),
        }),
      ),
      ['ForgeCommentEncoded', 'ReviewThread', 'ReviewThread_1'],
    );
  });
});
