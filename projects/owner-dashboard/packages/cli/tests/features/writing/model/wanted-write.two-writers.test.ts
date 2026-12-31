import { assert, describe, it } from '@effect/vitest';
import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Function, HashMap, Match, Option, Schema, Struct } from 'effect';

import { writeOf } from '#src/features/writing/model/wanted-write.ts';
import type { DocumentPath } from '#src/shared/model/document-path.ts';
import { everyEnd } from '#tests/helpers/every-order.ts';
import { afterCall, type SharedPage } from '#tests/helpers/shared-page.ts';

/**
 * Who writes the document of a session: the session itself, and the one that looks after it.
 */
type Writer = 'keeper' | 'session';

/**
 * A step of a writer, or the session's work going on.
 */
interface Step {
  readonly does: 'look' | 'read' | 'store' | 'work';
  readonly writer: Writer;
}

/**
 * What a writer has read, and then seen of the session.
 */
interface Knowledge {
  readonly seen: Option.Option<number>;
  readonly version: Option.Option<number>;
}

/**
 * The page, how far the session really is, and what each writer knows.
 */
interface World {
  readonly page: SharedPage;
  readonly progress: number;
  readonly writers: HashMap.HashMap<Writer, Knowledge>;
}

/**
 * What the session does, in the order of its life; the last is its end.
 */
const LIFE = ['It waits', 'It kneads', 'It bakes', 'It is done'];

/**
 * The document of the session.
 */
const PATH: DocumentPath = ['sessions', '/', DocumentIdSchema.make('bread')];

/**
 * The page once the keeper has created the document of a session that waits.
 */
const START: World = {
  page: HashMap.make([
    'sessions/bread',
    {
      data: {
        doing: 'It waits',
        order: 0,
      },
      version: 1,
    },
  ]),
  progress: 0,
  writers: HashMap.empty(),
};

/**
 * Reads the document of the session.
 */
const readSession = Schema.decodeUnknownOption(
  Schema.Struct({
    doing: Schema.String,
    order: Schema.Int,
  }),
);

/**
 * How far the page says that the session is, and its place in the line.
 */
const shown = ({ page }: World) => {
  const { doing, order } = HashMap.get(page, 'sessions/bread').pipe(
    Option.flatMap(({ data }) => {
      return readSession(data);
    }),
    Option.getOrThrow,
  );

  return {
    life: Array.findFirstIndex(LIFE, (does) => {
      return does === doing;
    }).pipe(Option.getOrThrow),
    order,
  };
};

/**
 * What a writer stores: how far the session is, and from the keeper its place in the line too.
 */
const fieldsOf = (writer: Writer, progress: number): Schema.JsonObject => {
  const report = {
    doing: Array.get(LIFE, progress).pipe(Option.getOrThrow),
  };

  if (writer !== 'keeper') {
    return report;
  }

  return Struct.assign(report, {
    order: 5,
  });
};

/**
 * The page after a writer has stored what it saw; as it was where it has not read and looked before.
 */
const stored = (page: SharedPage, writer: Writer, { seen, version }: Knowledge) => {
  return Option.match(seen, {
    onNone: Function.constant(page),
    onSome: (progress) => {
      const write = writeOf({
        fields: fieldsOf(writer, progress),
        path: PATH,
        version,
      });

      return afterCall(page, [write]);
    },
  });
};

/**
 * The world after a step.
 */
const afterStep = (world: World, { does, writer }: Step): World => {
  const known = Option.getOrElse(HashMap.get(world.writers, writer), (): Knowledge => {
    return {
      seen: Option.none(),
      version: Option.none(),
    };
  });

  return Match.value(does).pipe(
    Match.when('look', () => {
      return Struct.assign(world, {
        writers: HashMap.set(world.writers, writer, {
          seen: Option.some(world.progress),
          version: known.version,
        }),
      });
    }),
    Match.when('read', () => {
      return Struct.assign(world, {
        writers: HashMap.set(world.writers, writer, {
          seen: Option.none(),
          version: Option.map(HashMap.get(world.page, 'sessions/bread'), Struct.get('version')),
        }),
      });
    }),
    Match.when('store', () => {
      return Struct.assign(world, {
        page: stored(world.page, writer, known),
      });
    }),
    Match.when('work', () => {
      return Struct.assign(world, {
        progress: world.progress + 1,
      });
    }),
    Match.exhaustive,
  );
};

/**
 * What a writer does for one change, in the order the instructions give.
 */
const CHANGE: readonly Step['does'][] = ['read', 'look', 'store'];

/**
 * One change of a writer.
 */
const changing = (writer: Writer): readonly Step[] => {
  return Array.map(CHANGE, (does) => {
    return {
      does,
      writer,
    };
  });
};

/**
 * The session goes on with its work.
 */
const WORK: Step = {
  does: 'work',
  writer: 'session',
};

describe('The document of a session, which it and its keeper write', () => {
  it('never goes back, and keeps what each of them has stored, in every order', () => {
    const ends = everyEnd(
      {
        left: [
          [WORK, ...changing('session'), WORK, ...changing('session'), WORK],
          [...changing('keeper'), ...changing('keeper')],
        ],
        world: START,
      },
      {
        afterStep,
        assertKept: (before, after) => {
          const old = shown(before);
          const now = shown(after);

          assert.isAtLeast(now.life, old.life, 'an older report went over a newer one');
          assert.isAtLeast(now.order, old.order, 'the place in the line was lost');
        },
      },
    );

    assert.isAbove(ends.length, 1);

    Array.forEach(ends, (end) => {
      const { life, order } = shown(Array.reduce(changing('keeper'), end, afterStep));

      assert.strictEqual(LIFE[life], 'It is done');
      assert.strictEqual(order, 5);
    });
  });
});
