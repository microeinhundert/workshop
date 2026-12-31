import { assert, describe, it } from '@effect/vitest';
import { DateTime, Option, Schema, Struct } from 'effect';

import { paceWarning, paceWords } from '#src/features/map/model/pace.ts';
import { SessionFieldsSchema } from '#src/features/map/model/session.ts';
import { DocumentIdSchema } from '#src/shared/model/document-store.ts';

/**
 * Noon of a day in May.
 */
const NOON = Option.getOrThrow(
  DateTime.makeZoned('2026-05-01T12:00:00Z', {
    timeZone: 'UTC',
  }),
);

/**
 * A session at work, as the page reads it.
 */
const session = (fields: Schema.JsonObject) => {
  return Struct.assign(Option.getOrThrow(Schema.decodeOption(SessionFieldsSchema)(fields)), {
    id: DocumentIdSchema.make('basket'),
  });
};

describe('The pace of a session', () => {
  it.each([
    {
      fields: {
        startedAt: '2026-05-01T11:22:00Z',
        usual: 90,
      },
      words: '38 min on it, usual is 1 h 30 min.',
    },
    {
      fields: {
        startedAt: '2026-05-01T10:00:00Z',
      },
      words: '2 h on it.',
    },
    {
      fields: {
        startedAt: '2026-05-01T12:00:20Z',
        usual: 0,
      },
      words: '1 min on it.',
    },
  ])('is told as: $words', ({ fields, words }) => {
    assert.deepStrictEqual(paceWords(session(fields), NOON), Option.some(words));
  });

  it.each([
    {
      usual: 0,
    },
    {
      usual: 0.2,
    },
    {
      usual: 10_081,
    },
  ])('leaves out a usual time of $usual minutes, which is a slip', ({ usual }) => {
    const startedAt = '2026-05-01T11:22:00Z';

    assert.deepStrictEqual(
      paceWords(
        session({
          startedAt,
          usual,
        }),
        NOON,
      ),
      Option.some('38 min on it.'),
    );
  });

  it('is not known without a start', () => {
    assert.deepStrictEqual(paceWords(session({}), NOON), Option.none());
  });

  it.each([
    {
      fields: {
        startedAt: '2026-05-01T10:00:00Z',
        usual: 60,
      },
      name: 'says nothing at twice the usual time',
      warning: Option.none(),
    },
    {
      fields: {
        startedAt: '2026-05-01T09:59:00Z',
        usual: 60,
      },
      name: 'warns after more than twice the usual time',
      warning: Option.some('Takes much longer than usual'),
    },
    {
      fields: {
        health: 'stuck',
      },
      name: 'warns of a stuck one, whatever else is known',
      warning: Option.some('It is stuck'),
    },
    {
      fields: {
        health: 'stuck',
        healthNote: 'The oven does not answer',
      },
      name: 'says why it is stuck',
      warning: Option.some('The oven does not answer'),
    },
  ])('$name', ({ fields, warning }) => {
    assert.deepStrictEqual(paceWarning(session(fields), NOON), warning);
  });
});
