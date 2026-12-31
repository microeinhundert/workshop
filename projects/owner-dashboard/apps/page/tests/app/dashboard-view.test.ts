import { assert, describe, it } from '@effect/vitest';
import { DocumentIdSchema, MergeFieldsSchema, SessionFieldsSchema, TaskFieldsSchema } from '@microeinhundert/owner-dashboard-documents';
import { Array, Option, Record, Schema, Struct } from 'effect';

import { dashboardView, NextThing } from '#src/app/dashboard-view.ts';
import { type Dashboard, LOADING_DASHBOARD } from '#src/app/dashboard.ts';
import { headlineWords } from '#src/features/overview/model/headline.ts';
import { Collection } from '#src/shared/model/collection.ts';

/**
 * Stored documents by their ID.
 */
type Stored = {
  readonly [Id in string]: Schema.JsonObject;
};

/**
 * A collection as the page reads it.
 */
const loaded = <Fields extends object, Encoded>(schema: Schema.Codec<Fields, Encoded>, stored: Stored) => {
  return Collection.Loaded({
    documents: Array.map(Record.toEntries(stored), ([id, fields]) => {
      return Struct.assign(Option.getOrThrow(Schema.decodeUnknownOption(schema)(fields)), {
        id: DocumentIdSchema.make(id),
      });
    }),
  });
};

/**
 * A dashboard that has all of its collections, with these in them.
 */
const dashboardOf = ({ merges, tasks }: { readonly merges: Stored; readonly tasks: Stored }): Dashboard => {
  const none = Collection.Loaded({
    documents: [],
  });

  return {
    decisions: none,
    log: none,
    merges: loaded(MergeFieldsSchema, merges),
    sessions: loaded(SessionFieldsSchema, {
      one: {
        state: 'working',
      },
    }),
    status: none,
    streams: none,
    tasks: loaded(TaskFieldsSchema, tasks),
  };
};

/**
 * What only stands in the order, so that a list is not bare.
 */
const LATER = {
  later: {
    state: 'waiting',
  },
};

/**
 * What waits for the owner now.
 */
const READY = {
  state: 'ready',
  title: 'The basket',
};

/**
 * A task that waits for the owner now.
 */
const DUE = {
  group: 'now',
  title: 'Print the labels',
};

/**
 * What stands at the top, by its ID.
 */
const nextId = (dashboard: Dashboard) => {
  return Option.map(
    dashboardView(dashboard).next,
    NextThing.$match({
      MergeNext: ({ merge }): string => {
        return merge.id;
      },
      TaskNext: ({ task }): string => {
        return task.id;
      },
    }),
  );
};

/**
 * Two hours of a day in May.
 */
const middayOf = (day: number) => {
  return {
    from: `2026-05-0${day}T10:00:00Z`,
    to: `2026-05-0${day}T12:00:00Z`,
  };
};

describe('The top of the page', () => {
  it('has a merge before a step, and the step once the merge is ticked', () => {
    const tasks = {
      labels: DUE,
    };

    assert.deepStrictEqual(
      nextId(
        dashboardOf({
          merges: {
            basket: READY,
          },
          tasks,
        }),
      ),
      Option.some('basket'),
    );
    assert.deepStrictEqual(
      nextId(
        dashboardOf({
          merges: {
            basket: {
              ...READY,
              ticked: true,
            },
          },
          tasks,
        }),
      ),
      Option.some('labels'),
    );
  });

  it.each([
    {
      merge: {
        ...READY,
        state: 'merged',
      },
      name: 'a merge that is merged',
    },
    {
      merge: {
        kind: 'release',
        ticked: true,
      },
      name: 'a release that they ticked',
    },
  ])('does not need the owner for $name', ({ merge }) => {
    const { appointment, headline, map, next } = dashboardView(
      dashboardOf({
        merges: {
          basket: {
            ...merge,
            after: 'one',
            expected: middayOf(2),
          },
        },
        tasks: LATER,
      }),
    );

    assert.deepStrictEqual([next, appointment, Array.head(map.gates)], [Option.none(), Option.none(), Option.none()]);
    assert.strictEqual(headlineWords(headline), 'Nothing for you right now');
  });

  it('never has a release, which can wait', () => {
    const dashboard = dashboardOf({
      merges: {
        release: {
          ...READY,
          kind: 'release',
        },
      },
      tasks: LATER,
    });

    assert.deepStrictEqual(nextId(dashboard), Option.none());
    assert.strictEqual(headlineWords(dashboardView(dashboard).headline), 'Nothing for you right now');
  });

  it.each([
    {
      merges: {
        basket: READY,
        cakes: READY,
      },
      tasks: {
        labels: DUE,
      },
      words: '2\u00A0merges and 1\u00A0step for you',
    },
    {
      merges: {
        basket: READY,
      },
      tasks: LATER,
      words: '1\u00A0merge for you',
    },
    {
      merges: LATER,
      tasks: {
        labels: DUE,
        oven: DUE,
      },
      words: '2\u00A0steps for you',
    },
    {
      merges: {},
      tasks: {
        labels: DUE,
      },
      words: 'A part of the dashboard is missing',
    },
  ])('says: $words', ({ merges, tasks, words }) => {
    const { headline } = dashboardView(
      dashboardOf({
        merges,
        tasks,
      }),
    );

    assert.strictEqual(headlineWords(headline), words);
  });

  it('says nothing for sure while one collection is missing', () => {
    const { headline } = dashboardView({
      ...dashboardOf({
        merges: LATER,
        tasks: LATER,
      }),
      log: Collection.Loading(),
    });

    assert.strictEqual(headlineWords(headline), 'Loading…');
  });

  it('says that it did not load only where everything is lost', () => {
    const lost = Record.map(
      {
        ...LOADING_DASHBOARD,
      },
      () => {
        return Collection.Failed();
      },
    );

    assert.strictEqual(headlineWords(dashboardView(lost).headline), 'The dashboard did not load');
    assert.strictEqual(
      headlineWords(
        dashboardView({
          ...lost,
          log: Collection.Loaded({
            documents: [],
          }),
        }).headline,
      ),
      'A part of the dashboard is missing',
    );
  });

  it('tells what the owner is needed for first, and nothing that is due or done', () => {
    const { appointment } = dashboardView(
      dashboardOf({
        merges: {
          basket: {
            ...READY,
            expected: middayOf(1),
          },
          cakes: {
            expected: middayOf(4),
            title: 'Cakes',
          },
        },
        tasks: {
          film: {
            expected: middayOf(5),
            group: 'later',
          },
          labels: {
            ...DUE,
            expected: middayOf(2),
          },
          sign: {
            expected: middayOf(3),
            status: 'done',
          },
        },
      }),
    );

    assert.deepStrictEqual(Option.map(appointment, Struct.get('title')), Option.some('Cakes, to merge'));
  });
});
