import { assert, describe, it } from '@effect/vitest';
import { Array, HashMap, Option } from 'effect';

import { correctionsOf } from '#src/features/comparing/model/corrections.ts';
import type { GithubRecord } from '#src/features/comparing/model/github-record.ts';
import { savedFrom } from '#tests/helpers/shared-page.ts';

/**
 * A pull request that is open.
 */
const OPEN: GithubRecord = {
  __typename: 'PullRequest',
  mergedAt: Option.none(),
  state: 'OPEN',
};

/**
 * A pull request that is merged.
 */
const MERGED: GithubRecord = {
  __typename: 'PullRequest',
  mergedAt: Option.some('2026-05-01T10:00:00Z'),
  state: 'MERGED',
};

/**
 * What is written where the pull request of the oven is merged, and the page has this merge of the mill beside it.
 */
const writesBeside = (state: string, mill: GithubRecord) => {
  const page = HashMap.make(
    [
      'merges/mill',
      {
        data: {
          pullRequest: 13,
          state,
        },
        version: 4,
      },
    ],
    [
      'merges/oven',
      {
        data: {
          pullRequest: 12,
          state: 'ready',
        },
        version: 4,
      },
    ],
  );

  const corrections = correctionsOf(savedFrom(page), {
    open: [],
    records: HashMap.make([12, MERGED], [13, mill]),
  });

  return Array.flatMap(corrections, ({ writes }) => {
    return Array.map(writes, ({ op, path }) => {
      return `${op} ${path}`;
    });
  });
};

describe('A pull request that is merged', () => {
  it('goes from the list while another stays in it', () => {
    assert.deepStrictEqual(writesBeside('waiting', OPEN), ['delete merges/oven', 'set log/merged-12']);
  });

  it('is only marked where the list would be bare, which the page takes for lost', () => {
    assert.deepStrictEqual(writesBeside('merged', MERGED), ['update merges/oven', 'set log/merged-12']);
  });
});
