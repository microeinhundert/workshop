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
 * A merge of the mill, as the page has it.
 */
interface Mill {
  readonly number: number;
  readonly record: GithubRecord;
  readonly state: string;
}

/**
 * What is written where the pull request of the oven is merged, and the page has this merge of the mill beside it.
 */
const writesBeside = ({ number, record, state }: Mill) => {
  const page = HashMap.make(
    [
      'merges/mill',
      {
        data: {
          pullRequest: number,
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
    records: HashMap.make([12, MERGED], [number, record]),
  });

  return Array.flatMap(corrections, ({ writes }) => {
    return Array.map(writes, ({ op, path }) => {
      return `${op} ${path}`;
    });
  });
};

describe('A pull request that is merged', () => {
  it('goes from the list while another stays in it', () => {
    assert.deepStrictEqual(
      writesBeside({
        number: 13,
        record: OPEN,
        state: 'waiting',
      }),
      ['delete merges/oven', 'set log/merged-12'],
    );
  });

  it('is only marked where the list would be bare, which the page takes for lost', () => {
    assert.deepStrictEqual(
      writesBeside({
        number: 13,
        record: MERGED,
        state: 'merged',
      }),
      ['update merges/oven', 'set log/merged-12'],
    );
  });

  it('is in the log once, though two merges of the page name it', () => {
    assert.deepStrictEqual(
      writesBeside({
        number: 12,
        record: MERGED,
        state: 'ready',
      }),
      ['update merges/mill', 'set log/merged-12', 'update merges/oven'],
    );
  });

  it('is in the log though another merge that names it is marked already', () => {
    assert.deepStrictEqual(
      writesBeside({
        number: 12,
        record: MERGED,
        state: 'merged',
      }),
      ['update merges/oven', 'set log/merged-12'],
    );
  });
});
