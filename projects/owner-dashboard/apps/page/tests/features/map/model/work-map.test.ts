import { assert, describe, it } from '@effect/vitest';
import { Array, Option, Schema, Struct } from 'effect';

import type { Gate } from '#src/features/map/model/gate.ts';
import { SessionFieldsSchema } from '#src/features/map/model/session.ts';
import { type StreamOnMap, workMap } from '#src/features/map/model/work-map.ts';
import { streamName, WorkStreamFieldsSchema } from '#src/features/map/model/work-stream.ts';
import { DocumentIdSchema } from '#src/shared/model/document-store.ts';

/**
 * A session as the page reads it.
 */
const session = (id: string, fields: Schema.JsonObject) => {
  return Struct.assign(Option.getOrThrow(Schema.decodeOption(SessionFieldsSchema)(fields)), {
    id: DocumentIdSchema.make(id),
  });
};

/**
 * A stream as the page reads it.
 */
const stream = (id: string, order: number) => {
  return Struct.assign(
    Option.getOrThrow(
      Schema.decodeOption(WorkStreamFieldsSchema)({
        order,
        title: id,
      }),
    ),
    {
      id: DocumentIdSchema.make(id),
    },
  );
};

/**
 * What waits for the owner behind a session.
 */
const gateBehind = (after: string): Gate => {
  return {
    after: DocumentIdSchema.make(after),
    expected: Option.none(),
    holds: Option.none(),
    id: DocumentIdSchema.make(`after-${after}`),
    isDue: false,
    kind: 'task',
    references: [],
    title: 'Taste it',
    waits: Option.none(),
    why: Option.none(),
  };
};

/**
 * The IDs of what stands in a stream.
 */
const idsIn = ({ beside, main, stream: { id } }: StreamOnMap) => {
  return {
    beside: Array.map(beside, (row) => {
      return row.session.id;
    }),
    id,
    main: Array.map(main, (row) => {
      return row.session.id;
    }),
  };
};

describe('The map of the work', () => {
  it('has each stream in its order, with its line and what stands beside it', () => {
    const { streams } = workMap({
      gates: [],
      sessions: [
        session('oven', {
          lane: 'engine',
          order: 2,
          stream: 'bread',
        }),
        session('basket', {
          lane: 'engine',
          order: 1,
          stream: 'bread',
        }),
        session('photographs', {
          stream: 'bread',
        }),
        session('receipt', {
          stream: 'office',
        }),
      ],
      streams: [stream('office', 2), stream('bread', 1)],
    });

    assert.deepStrictEqual(Array.map(streams, idsIn), [
      {
        beside: ['photographs'],
        id: 'bread',
        main: ['basket', 'oven'],
      },
      {
        beside: [],
        id: 'office',
        main: ['receipt'],
      },
    ]);
  });

  it('still shows a session whose stream or state nobody knows, and leaves out a done one', () => {
    const { streams } = workMap({
      gates: [],
      sessions: [
        session('lost', {
          state: 7,
          stream: 'gone',
        }),
        session('alone', {}),
        session('done', {
          state: 'done',
        }),
      ],
      streams: [stream('bread', 1)],
    });

    assert.deepStrictEqual(
      Array.map(streams, ({ main, stream: own }) => {
        return [
          streamName(own),
          ...Array.map(main, (row) => {
            return row.session.id;
          }),
        ];
      }),
      [['Everything else', 'lost', 'alone'], ['bread']],
    );
  });

  it('has what waits for the owner behind each session, and nothing behind one that is done', () => {
    const { connections, gates, streams } = workMap({
      gates: [gateBehind('basket'), gateBehind('done')],
      sessions: [
        session('basket', {}),
        session('done', {
          state: 'done',
        }),
      ],
      streams: [],
    });

    assert.deepStrictEqual(Array.map(gates, Struct.get('id')), ['after-basket']);
    assert.deepStrictEqual(
      Array.flatMap(streams, ({ main }) => {
        return Array.flatMap(main, Struct.get('gates'));
      }),
      gates,
    );
    assert.deepStrictEqual(connections, [
      {
        from: 'session basket',
        kind: 'gate',
        to: 'task after-basket',
      },
    ]);
  });

  it('joins what follows on what once, and nothing with itself', () => {
    const { connections } = workMap({
      gates: [],
      sessions: [
        session('basket', {
          lane: 'engine',
        }),
        session('photographs', {}),
        session('oven', {
          after: ['basket', 'basket', 'photographs', 'oven', 'unknown'],
          lane: 'engine',
        }),
      ],
      streams: [],
    });

    assert.deepStrictEqual(connections, [
      {
        from: 'session basket',
        kind: 'along',
        to: 'session oven',
      },
      {
        from: 'session photographs',
        kind: 'aside',
        to: 'session oven',
      },
    ]);
  });
});
