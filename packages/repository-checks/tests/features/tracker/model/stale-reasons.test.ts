import { assert, describe, it } from '@effect/vitest';
import { DateTime, Option, Struct } from 'effect';

import { staleLines, staleReasons } from '#src/features/tracker/model/stale-reasons.ts';
import type { Blocker, OpenIssue, PullRequest } from '#src/features/tracker/model/tracker-records.ts';

/**
 * A moment by its text.
 */
const at = (text: string) => {
  return DateTime.toUtc(Option.getOrThrow(DateTime.make(text)));
};

/**
 * An issue that last changed at noon, with these fields of its own.
 */
const issueWith = (fields: Partial<OpenIssue>): OpenIssue => {
  return {
    blockers: {
      all: 0,
      open: 0,
    },
    body: 'What is wrong.',
    changedAt: at('2026-12-27T12:00:00Z'),
    isReopened: false,
    number: 7,
    title: 'An issue',
    ...fields,
  };
};

/**
 * What an issue is judged by beside itself.
 */
type Surroundings = Parameters<typeof staleReasons>[1];

/**
 * What surrounds an issue two hours after it changed, with these fields of its own.
 */
const surroundedBy = (fields: Partial<Surroundings>): Surroundings => {
  return {
    blockers: [],
    now: at('2026-12-27T14:00:00Z'),
    pullRequests: [],
    ...fields,
  };
};

/**
 * A pull request that was merged an hour after the issue changed.
 */
const merged = (number: number, body: string): PullRequest => {
  return {
    body,
    mergedAt: at('2026-12-27T13:00:00Z'),
    number,
  };
};

/**
 * An issue that was closed with all its work done, with these fields of its own.
 */
const finishedBlocker = (fields: Partial<Blocker>): Blocker => {
  return {
    body: '- [x] done',
    isDropped: false,
    isOpen: false,
    number: 3,
    ...fields,
  };
};

/**
 * A day after the issue changed.
 */
const NEXT_DAY = at('2026-12-28T12:00:00Z');

/**
 * An issue whose boxes are all ticked.
 */
const TICKED = issueWith({
  body: '- [x] one\n- [x] two',
});

describe('staleReasons', () => {
  describe('by the boxes', () => {
    it('takes an issue with every box ticked for finished once it was quiet for a day', () => {
      assert.deepStrictEqual(
        staleReasons(
          TICKED,
          surroundedBy({
            now: NEXT_DAY,
          }),
        ),
        ['every box is ticked (2)'],
      );
      assert.deepStrictEqual(staleReasons(TICKED, surroundedBy({})), []);
    });

    it('leaves one alone that an open pull request names, however long that is open', () => {
      const open: PullRequest = {
        body: 'Closes #7',
        mergedAt: null,
        number: 20,
      };

      assert.deepStrictEqual(
        staleReasons(
          TICKED,
          surroundedBy({
            now: NEXT_DAY,
            pullRequests: [open],
          }),
        ),
        [],
      );
    });

    it('leaves one without boxes and one with a box to tick alone', () => {
      const later = surroundedBy({
        now: NEXT_DAY,
      });

      const unfinished = issueWith({
        body: '- [x] one\n- [ ] two',
      });

      assert.deepStrictEqual(staleReasons(issueWith({}), later), []);
      assert.deepStrictEqual(staleReasons(unfinished, later), []);
    });
  });

  describe('by the blockers', () => {
    it('says which blocker was dropped, though the issue waits for another one too', () => {
      const blockers = [
        finishedBlocker({
          isDropped: true,
          number: 18,
        }),
        finishedBlocker({
          isOpen: true,
          number: 19,
        }),
      ];

      assert.deepStrictEqual(
        staleReasons(
          issueWith({}),
          surroundedBy({
            blockers,
          }),
        ),
        ['it waits for work that will not come: closed as not planned, #18'],
      );
    });

    it('says which blocker was closed with boxes left unticked, once nothing else is waited for', () => {
      const unfinished = finishedBlocker({
        body: '- [x] one\n- [ ] two',
      });

      const other = finishedBlocker({
        isOpen: true,
        number: 19,
      });

      assert.deepStrictEqual(
        staleReasons(
          issueWith({}),
          surroundedBy({
            blockers: [unfinished],
          }),
        ),
        ['all it waits for is closed, but with boxes left unticked: #3 (1)'],
      );
      assert.deepStrictEqual(
        staleReasons(
          issueWith({}),
          surroundedBy({
            blockers: [unfinished, other],
          }),
        ),
        [],
      );
    });

    it('takes a blocker that was simply finished for no reason', () => {
      assert.deepStrictEqual(
        staleReasons(
          issueWith({}),
          surroundedBy({
            blockers: [finishedBlocker({})],
          }),
        ),
        [],
      );
    });
  });

  describe('by the merged pull requests', () => {
    it('finds one GitHub left open though a merged pull request was to close it, however lately it changed', () => {
      const pullRequests = [merged(20, 'Closes #6, #7')];

      const touched = issueWith({
        changedAt: at('2026-12-27T13:30:00Z'),
      });

      const surroundings = surroundedBy({
        pullRequests,
      });

      assert.deepStrictEqual(staleReasons(touched, surroundings), ['pull request #20 has merged to close this, and it is still open']);
      assert.deepStrictEqual(
        staleReasons(
          Struct.assign(touched, {
            isReopened: true,
          }),
          surroundings,
        ),
        [],
      );
    });

    it('leaves one alone that was opened again, until another pull request is merged to close it', () => {
      const again = issueWith({
        isReopened: true,
      });

      const surroundings = surroundedBy({
        pullRequests: [merged(20, 'Closes #7'), merged(21, 'Fixes #7')],
      });

      assert.deepStrictEqual(staleReasons(again, surroundings), ['pull requests #20, #21 have merged to close this, and it is still open']);
    });

    it('finds one a part of which was merged until somebody touches it, and says that its boxes are ticked at once', () => {
      const surroundings = surroundedBy({
        pullRequests: [merged(20, 'Part of #7'), merged(21, 'Part of #7: the rest')],
      });

      const touched = Struct.assign(TICKED, {
        changedAt: at('2026-12-27T13:30:00Z'),
      });

      assert.deepStrictEqual(staleReasons(TICKED, surroundings), ['pull requests #20, #21 have merged as a part of this, and nothing was changed here since', 'every box is ticked (2)']);
      assert.deepStrictEqual(staleReasons(touched, surroundings), []);
    });

    it('takes a plain mention for no reason', () => {
      assert.deepStrictEqual(
        staleReasons(
          issueWith({}),
          surroundedBy({
            pullRequests: [merged(20, 'Not covered: the list (#7).')],
          }),
        ),
        [],
      );
    });
  });

  describe('as lines', () => {
    it('prints no control character of a title, nor one that turns the text around', () => {
      const issue = issueWith({
        title: '\u001B[2JA title\r\n\u202Ewith a trap',
      });

      assert.deepStrictEqual(staleLines(issue, ['one', 'two']), ['#7 [2JA title with a trap', '  - one', '  - two']);
    });
  });
});
