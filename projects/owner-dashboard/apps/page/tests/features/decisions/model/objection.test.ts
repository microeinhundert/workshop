import { assert, describe, it } from '@effect/vitest';
import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Option } from 'effect';

import type { Decision } from '#src/features/decisions/model/decision.ts';
import { objectionTo } from '#src/features/decisions/model/objection.ts';

/**
 * A decision of which nothing but the objection is known.
 */
const decisionWith = (objected: Decision['objected']): Decision => {
  return {
    at: Option.none(),
    id: DocumentIdSchema.make('weight'),
    links: [],
    objected,
    objectedAt: Option.none(),
    text: Option.none(),
    why: Option.none(),
  };
};

describe('An objection', () => {
  it.each([
    {
      now: true,
      stored: Option.none(),
      what: 'is made where there is none yet',
    },
    {
      now: true,
      stored: Option.some(false),
      what: 'is made again after it was taken back',
    },
    {
      now: false,
      stored: Option.some(true),
      what: 'is taken back where there is one',
    },
  ])('$what', ({ now, stored }) => {
    const { collection, fieldsAt, id } = objectionTo(decisionWith(stored));

    assert.strictEqual(collection, 'decisions');
    assert.strictEqual(id, 'weight');
    assert.deepStrictEqual(fieldsAt('2026-04-15T09:30:00.000Z'), {
      objected: now,
      objectedAt: '2026-04-15T09:30:00.000Z',
    });
  });
});
