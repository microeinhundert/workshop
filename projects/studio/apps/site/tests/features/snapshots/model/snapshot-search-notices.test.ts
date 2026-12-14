import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import type { SnapshotScanCoverage } from '#src/features/snapshots/model/snapshot-scan.ts';
import { NO_SEARCH_NOTICES, noticeCountOf, noticesLabel, searchNoticesOf } from '#src/features/snapshots/model/snapshot-search-notices.ts';

/**
 * The coverage of a search whose providers all answered and whose scan the provider's results ended.
 */
const CLEAN_COVERAGE: SnapshotScanCoverage = {
  candidates: 10,
  drops: [],
  isBudgetSpent: false,
  issues: [],
  providers: ['commons'],
  requests: 1,
};

/**
 * The keys of the notes about a search of Commons and Openverse that spent its budget after judging `candidates`.
 */
const aboutKeysOf = (candidates: number) => {
  return Array.map(
    searchNoticesOf({
      ...CLEAN_COVERAGE,
      candidates,
      isBudgetSpent: true,
      providers: ['commons', 'openverse'],
    }).about,
    ({ key }) => {
      return key;
    },
  );
};

describe('Snapshot search notices', () => {
  it('has none for a search that has nothing to say about itself', () => {
    assert.deepStrictEqual(searchNoticesOf(CLEAN_COVERAGE), NO_SEARCH_NOTICES);
    assert.strictEqual(noticeCountOf(NO_SEARCH_NOTICES), 0);
  });

  it('keys each provider that could not answer by its name, with the words of its failure', () => {
    const notices = searchNoticesOf({
      ...CLEAN_COVERAGE,
      issues: [
        {
          message: 'Openverse asked to slow down; try again shortly',
          provider: 'openverse',
          retryAfter: Option.some(30),
        },
        {
          message: 'Flickr is off',
          provider: 'flickr',
          retryAfter: Option.none(),
        },
      ],
    });

    assert.deepStrictEqual(notices.issues, [
      {
        key: 'openverse',
        text: 'Openverse asked to slow down; try again shortly (it asked to wait 30 s)',
      },
      {
        key: 'flickr',
        text: 'Flickr is off',
      },
    ]);
  });

  it('keys the capture date note by its provider and the budget warning by a constant, whatever the totals', () => {
    assert.deepStrictEqual(aboutKeysOf(200), ['openverse', 'budget']);
    assert.deepStrictEqual(aboutKeysOf(400), ['openverse', 'budget']);
  });

  it('words the budget warning with the candidates checked and the requests made', () => {
    const { about } = searchNoticesOf({
      ...CLEAN_COVERAGE,
      candidates: 200,
      isBudgetSpent: true,
      requests: 4,
    });

    assert.deepStrictEqual(about, [
      {
        key: 'budget',
        text: 'Filters may limit coverage: 200 candidates checked in 4 requests, and more may match further on.',
      },
    ]);
  });

  it('counts the notices of both groups', () => {
    const notices = searchNoticesOf({
      ...CLEAN_COVERAGE,
      isBudgetSpent: true,
      issues: [
        {
          message: 'Flickr is off',
          provider: 'flickr',
          retryAfter: Option.none(),
        },
      ],
      providers: ['openverse'],
    });

    assert.strictEqual(noticeCountOf(notices), 3);
  });

  it('calls the button that opens the notices with how many there are', () => {
    assert.strictEqual(noticesLabel(3), 'Search notices (3)');
  });
});
