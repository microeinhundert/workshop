import { assert, describe, it } from '@effect/vitest';
import { Array, HashMap, Option, type Schema } from 'effect';

import { correctionsOf, namedNumbers } from '#src/features/comparing/model/corrections.ts';
import type { GithubRecord, GithubState } from '#src/features/comparing/model/github-record.ts';
import { savedFrom } from '#tests/helpers/shared-page.ts';

/**
 * What is found on a page with this one document, by the records of the numbers that GitHub is asked about.
 */
const foundOn = (path: string, data: Schema.JsonObject, { open = [], records = HashMap.empty() }: Partial<GithubState>) => {
  const page = HashMap.make([
    path,
    {
      data,
      version: 4,
    },
  ]);

  const saved = savedFrom(page);
  const asked = namedNumbers(saved);

  return correctionsOf(saved, {
    open,
    records: HashMap.filter(records, (_record, number) => {
      return Array.contains(asked, number);
    }),
  });
};

/**
 * A pull request that is open.
 */
const OPEN: GithubRecord = {
  __typename: 'PullRequest',
  mergedAt: Option.none(),
  state: 'OPEN',
};

/**
 * A pull request that was closed without a merge.
 */
const DROPPED: GithubRecord = {
  __typename: 'PullRequest',
  mergedAt: Option.none(),
  state: 'CLOSED',
};

/**
 * An issue that is closed.
 */
const CLOSED: GithubRecord = {
  __typename: 'Issue',
  labels: {
    nodes: [],
  },
  state: 'CLOSED',
};

describe('What the Dashboard says otherwise than GitHub', () => {
  it('is nothing where both say the same', () => {
    const found = foundOn(
      'merges/oven',
      {
        pullRequest: 12,
      },
      {
        open: [
          {
            isDraft: false,
            number: 12,
            title: 'The oven',
          },
          {
            isDraft: true,
            number: 13,
            title: 'Not ready',
          },
        ],
        records: HashMap.make([12, OPEN]),
      },
    );

    assert.deepStrictEqual(found, []);
  });

  it('keeps every other field of a ticket it puts right, and what is no ticket', () => {
    const found = foundOn(
      'streams/bread',
      {
        tickets: [
          {
            issue: 7,
            note: 'with seeds',
            state: 'working',
          },
          {
            title: 'No ticket yet',
          },
          'Bake',
        ],
      },
      {
        records: HashMap.make([7, CLOSED]),
      },
    );

    assert.deepStrictEqual(found, [
      {
        found: 'streams/bread is out of date: issue 7 is done.',
        writes: [
          {
            data: {
              tickets: [
                {
                  issue: 7,
                  note: 'with seeds',
                  state: 'done',
                },
                {
                  title: 'No ticket yet',
                },
                'Bake',
              ],
            },
            ifVersion: 4,
            op: 'update',
            path: 'streams/bread',
          },
        ],
      },
    ]);
  });

  it.each([
    {
      data: {
        pullRequest: 12,
      },
      name: 'a pull request that was closed without a merge',
      path: 'merges/oven',
      record: DROPPED,
      says: 'closed without a merge',
    },
    {
      data: {
        pullRequest: 12,
        ticked: true,
      },
      name: 'a merge the owner ticked that is still open',
      path: 'merges/oven',
      record: OPEN,
      says: 'still open',
    },
    {
      data: {
        pullRequest: 12,
      },
      name: 'an issue in the place of a pull request',
      path: 'merges/oven',
      record: CLOSED,
      says: 'is an issue',
    },
    {
      data: {
        pullRequest: 11,
      },
      name: 'a pull request that does not exist',
      path: 'merges/oven',
      record: OPEN,
      says: 'There is no pull request 11',
    },
    {
      data: {
        pullRequest: 'twelve',
      },
      name: 'a merge whose pull request cannot be read',
      path: 'merges/oven',
      record: OPEN,
      says: 'merges/oven names no pull request',
    },
    {
      data: {
        links: [
          {
            to: 'issues/12',
          },
        ],
      },
      name: 'a task whose every link is closed',
      path: 'tasks/taste',
      record: CLOSED,
      says: 'Everything that tasks/taste links to is closed',
    },
  ])('names $name, and leaves it to the session', ({ data, path, record, says }) => {
    const found = foundOn(path, data, {
      records: HashMap.make([12, record]),
    });

    const [first] = found;

    assert.strictEqual(found.length, 1);
    assert.include(first?.found, says);
    assert.deepStrictEqual(first?.writes, []);
  });

  it('says nothing of a task that is done, or of which something is open', () => {
    const links = [
      {
        to: 'issues/7',
      },
      {
        to: 'pull/12',
      },
    ];

    const records = HashMap.make([7, CLOSED], [12, OPEN]);

    assert.deepStrictEqual(
      foundOn(
        'tasks/taste',
        {
          links,
        },
        {
          records,
        },
      ),
      [],
    );
    assert.deepStrictEqual(
      foundOn(
        'tasks/taste',
        {
          links: Array.take(links, 1),
          status: 'done',
        },
        {
          records,
        },
      ),
      [],
    );
  });

  it('names an open pull request that the page does not know', () => {
    const [first] = foundOn(
      'tasks/taste',
      {},
      {
        open: [
          {
            isDraft: false,
            number: 12,
            title: 'The oven',
          },
        ],
      },
    );

    assert.include(first?.found, 'Pull request 12 ("The oven") is open');
  });
});
