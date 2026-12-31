import { assert, describe, it } from '@effect/vitest';
import { Struct } from 'effect';

import { DecisionFieldsSchema, LogFieldsSchema, MergeFieldsSchema, SessionFieldsSchema, StatusFieldsSchema, StreamFieldsSchema, TaskFieldsSchema } from '#src/app/documents.ts';

// Documents that sessions wrote long ago hold these names, so a name that is missing here is a decision of the owner.
describe('The names of the stored fields', () => {
  it.each([
    {
      collection: 'decisions',
      fields: DecisionFieldsSchema.fields,
      names: ['at', 'links', 'objected', 'objectedAt', 'text', 'why'],
    },
    {
      collection: 'log',
      fields: LogFieldsSchema.fields,
      names: ['at', 'links', 'text'],
    },
    {
      collection: 'merges',
      fields: MergeFieldsSchema.fields,
      names: ['after', 'changedAt', 'expected', 'kind', 'links', 'order', 'pullRequest', 'state', 'ticked', 'title', 'untested', 'waits', 'why'],
    },
    {
      collection: 'sessions',
      fields: SessionFieldsSchema.fields,
      names: ['activeAt', 'after', 'doing', 'engine', 'health', 'healthNote', 'lane', 'links', 'note', 'order', 'reportedAt', 'sidebar', 'startedAt', 'state', 'stream', 'then', 'title', 'usual'],
    },
    {
      collection: 'status',
      fields: StatusFieldsSchema.fields,
      names: ['checkedAt', 'line', 'usage'],
    },
    {
      collection: 'streams',
      fields: StreamFieldsSchema.fields,
      names: ['goal', 'order', 'tickets', 'title'],
    },
    {
      collection: 'tasks',
      fields: TaskFieldsSchema.fields,
      names: ['after', 'changedAt', 'expected', 'group', 'holds', 'links', 'more', 'note', 'order', 'status', 'steps', 'title', 'waits', 'why'],
    },
  ])('stay what they are in $collection', ({ fields, names }) => {
    assert.sameMembers(Struct.keys(fields), names);
  });
});
