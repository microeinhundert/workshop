import { assert, describe, it } from '@effect/vitest';
import { Array, HashMap, Option, Schema } from 'effect';

import { everyEnd } from '#tests/helpers/every-order.ts';
import { afterStep, START, type Step, type World } from '#tests/helpers/parallel-work.ts';

/**
 * How far a ticket is on the page, in the order of its life.
 */
const LIFE = ['waiting', 'working', 'done'];

/**
 * Reads the stream of the invented page.
 */
const readStream = Schema.decodeUnknownOption(
  Schema.Struct({
    tickets: Schema.Array(
      Schema.Struct({
        state: Schema.String,
      }),
    ),
    title: Schema.String,
  }),
);

/**
 * Reads a merge that the page holds and does not show.
 */
const readMerged = Schema.decodeUnknownOption(
  Schema.Struct({
    state: Schema.Literal('merged'),
  }),
);

/**
 * What the owner sees on the page: how far the ticket is, whether the
 * pull request still waits for them, and how the stream is called.
 */
const seen = ({ page }: World) => {
  const stream = Option.flatMap(HashMap.get(page, 'streams/bread'), ({ data }) => {
    return readStream(data);
  });

  const merged = Option.flatMap(HashMap.get(page, 'merges/oven'), ({ data }) => {
    return readMerged(data);
  });

  const { tickets, title } = Option.getOrThrow(stream);

  return {
    isAsked: Option.isNone(merged),
    isLogged: HashMap.has(page, 'log/merged-12'),
    life: Array.findFirstIndex(LIFE, (state) => {
      return Array.some(tickets, (ticket) => {
        return ticket.state === state;
      });
    }).pipe(Option.getOrThrow),
    title,
  };
};

/**
 * What a session does to put the page right.
 */
const correcting = (session: Step['session']): readonly Step[] => {
  return [
    {
      does: 'read',
      session,
    },
    {
      does: 'ask',
      session,
    },
    {
      does: 'store',
      session,
    },
  ];
};

/**
 * A step of the world beside the sessions.
 */
const beside = (does: Step['does']): Step => {
  return {
    does,
    session: 'seller',
  };
};

/**
 * What happens side by side: one session corrects the page twice, another once,
 * while the work goes on to its end and somebody gives the stream another title.
 */
const SIDE_BY_SIDE: readonly (readonly Step[])[] = [[...correcting('baker'), ...correcting('baker')], correcting('miller'), Array.replicate(beside('progress'), 3), [beside('rename')]];

/**
 * Holds a step against what no order of the steps may do to the page.
 */
const assertKept = (before: World, after: World) => {
  const old = seen(before);
  const now = seen(after);

  assert.isAtLeast(now.life, old.life, 'an older truth went over a newer one');
  assert.isTrue(old.isAsked || !now.isAsked, 'a merge came back');
  assert.strictEqual(now.isLogged, !now.isAsked, 'the log and the merges differ');
  assert.strictEqual(now.title, `${after.names}`, 'the title of another was lost');
};

describe('Sessions that write at the same time', () => {
  it('never put an older truth over a newer one, lose what another wrote, or leave what the next cannot put right', () => {
    const ends = everyEnd(
      {
        left: SIDE_BY_SIDE,
        world: START,
      },
      {
        afterStep,
        assertKept,
      },
    );

    assert.isAbove(ends.length, 1);

    Array.forEach(ends, (end) => {
      const { isAsked, life } = seen(Array.reduce(correcting('miller'), end, afterStep));

      assert.strictEqual(life, 2);
      assert.isFalse(isAsked);
    });
  });
});
