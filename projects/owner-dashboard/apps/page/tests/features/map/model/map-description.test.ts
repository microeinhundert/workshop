import { assert, describe, it } from '@effect/vitest';
import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option } from 'effect';

import { EXAMPLE_NOW, exampleMoment } from '#.storybook/example-moments.ts';
import { LATER_GATE, ORDERING, WAITING_SESSION, WORKING_SESSION } from '#.storybook/example-sessions.ts';
import type { Gate } from '#src/features/map/model/gate.ts';
import { mapDescription } from '#src/features/map/model/map-description.ts';
import type { Session } from '#src/features/map/model/session.ts';
import { workMap } from '#src/features/map/model/work-map.ts';

/**
 * The blocks of these sessions, in the words of the map.
 */
const blocksOf = (sessions: readonly Session[], gates: readonly Gate[] = []) => {
  const { groups } = mapDescription(
    workMap({
      gates,
      sessions,
      streams: [ORDERING],
    }),
    EXAMPLE_NOW,
  );

  return Array.flatMap(groups, ({ beside, line }) => {
    return [...line, ...beside];
  });
};

describe('What the map says', () => {
  it('says of a session at work what it does and for how long', () => {
    const [block] = blocksOf([WORKING_SESSION]);

    assert.deepInclude(block, {
      details: ['Then: the basket on a phone without a network', '1 h 25 min on it, usual is 1 h 30 min.'],
      isActive: true,
      lead: Option.some('Trying the basket with a hundred kinds of bread.'),
      status: Option.some('Has the engine, last active 11:26'),
      warning: Option.none(),
    });
  });

  it('says that a session needs a look when it takes more than twice the usual time', () => {
    const [block] = blocksOf([
      {
        ...WORKING_SESSION,
        engine: Option.none(),
        startedAt: Option.some(exampleMoment('2026-04-15T05:00:00Z')),
      },
    ]);

    assert.deepStrictEqual(block?.warning, Option.some('Takes much longer than usual'));
    assert.deepStrictEqual(block?.status, Option.some('At work, last active 11:26'));
  });

  it('says of a session that waits its note alone, whatever else is stored', () => {
    const [block] = blocksOf([
      {
        ...WORKING_SESSION,
        note: Option.some('Whenever the oven is free.'),
        state: Option.some('queued'),
      },
    ]);

    assert.deepInclude(block, {
      details: ['Whenever the oven is free.'],
      isActive: false,
      lead: Option.none(),
      status: Option.none(),
      warning: Option.none(),
    });
  });

  it('names a session at work of which nothing else could be read', () => {
    const [block] = blocksOf([
      {
        ...WAITING_SESSION,
        state: Option.some('working'),
        title: Option.none(),
      },
    ]);

    assert.deepInclude(block, {
      details: [],
      status: Option.some('At work'),
      title: 'A session without a title',
    });
  });

  it('joins what follows on what once and nothing with itself, and says the same in words', () => {
    const beside = {
      ...WAITING_SESSION,
      id: DocumentIdSchema.make('photographs'),
      lane: Option.none(),
    };

    const { connections, groups } = mapDescription(
      workMap({
        gates: [],
        sessions: [
          WORKING_SESSION,
          beside,
          {
            ...WAITING_SESSION,
            after: [WORKING_SESSION.id, WORKING_SESSION.id, beside.id, WAITING_SESSION.id, DocumentIdSchema.make('unknown')],
          },
        ],
        streams: [ORDERING],
      }),
      EXAMPLE_NOW,
    );

    const needed = Array.flatMap(groups, ({ beside: apart, line }) => {
      return Array.map([...line, ...apart], ({ next }) => {
        return next;
      });
    });

    assert.deepStrictEqual(
      Array.map(connections, ({ from, isInSequence, to }) => {
        return `${from}, ${to}, in sequence: ${isInSequence}`;
      }),
      ['session basket, session ovens, in sequence: true', 'session photographs, session ovens, in sequence: false'],
    );
    assert.deepStrictEqual(needed, [Option.some('Needed for: Orders for the same day'), Option.none(), Option.some('Needed for: Orders for the same day')]);
  });

  it('says what the owner has to do behind a session, and what stands still until then', () => {
    const [block] = blocksOf(
      [WORKING_SESSION],
      [
        {
          ...LATER_GATE,
          expected: Option.none(),
          isDue: true,
        },
      ],
    );

    assert.deepInclude(block?.attachments[0], {
      caption: 'Your turn',
      details: ['Only you know how they should taste.', 'Until you do it, this stands still: the cakes in the shop.', 'Waits for: the first cakes.'],
      isDue: true,
      title: 'Taste the new cakes',
    });
  });

  it('says how far each ticket of a stream is', () => {
    const { groups } = mapDescription(
      workMap({
        gates: [],
        sessions: [],
        streams: [
          ORDERING,
          {
            ...ORDERING,
            tickets: [],
          },
        ],
      }),
      EXAMPLE_NOW,
    );

    const [counted, uncounted] = Array.map(groups, ({ progress }) => {
      return Option.map(progress, ({ label, steps, summary }) => {
        return [
          summary,
          label,
          ...Array.map(steps, ({ progress: state, status, title }) => {
            return `${state}, ${status}: ${title}`;
          }),
        ];
      });
    });

    assert.deepStrictEqual(counted, Option.some(['1 of 3 done', 'Show 3\u00A0tickets', 'done, Done: Opening hours', 'active, In work: The basket on a phone', 'open, To do: Orders for the same day']));
    assert.deepStrictEqual(uncounted, Option.none());
  });
});
