import { assert, describe, layer } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { EMPTY_PROJECT } from '#tests/helpers/fake-tracker.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { runTracker, runTrackerWith } from '#tests/helpers/tracker-run.ts';

/**
 * The settings of a configuration that limits a title led by an emoji to six words after it.
 */
const SIX_WORD_RULE = {
  titleRule: {
    emojiPrefixMaxWords: 6,
  },
};

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Tracker command create rules', (it) => {
  describe('the title rule', () => {
    it.effect('a title led by an emoji over the word limit exits 2 naming the count, before any call', () => {
      return Effect.gen(function* () {
        const run = yield* runTrackerWith(SIX_WORD_RULE, EMPTY_PROJECT, ['create', 'T', '🐛 Fix the login form on the start page']);

        assert.deepStrictEqual([run.exitCode, run.stderr, run.calls], [2, ['\nERROR\n  The title has 8 words after its leading emoji, and the configured title rule allows 6: shorten it to 6 words or fewer after the emoji.'], []]);
      });
    });

    it.effect('a title led by an emoji of exactly the word limit is created', () => {
      return Effect.gen(function* () {
        const run = yield* runTrackerWith(SIX_WORD_RULE, EMPTY_PROJECT, ['create', 'T', '🐛 Fix the login form start page']);

        assert.deepStrictEqual([run.exitCode, run.stdout], [0, ['T-8']]);
      });
    });

    it.effect('a title with no leading emoji is not counted', () => {
      return Effect.gen(function* () {
        const run = yield* runTrackerWith(SIX_WORD_RULE, EMPTY_PROJECT, ['create', 'T', 'Fix the login form on the start page and the account page']);

        assert.deepStrictEqual([run.exitCode, run.stdout], [0, ['T-8']]);
      });
    });
  });

  describe('usage', () => {
    it.effect('an option the command does not have, such as --space or --summary, exits 2 with usage', () => {
      return Effect.gen(function* () {
        const space = yield* runTracker(EMPTY_PROJECT, ['create', 'T', 'Fix the login form', '--space', 'U']);
        const summary = yield* runTracker(EMPTY_PROJECT, ['create', 'T', 'Fix the login form', '--summary', 'Other']);

        assert.deepStrictEqual([space.exitCode, summary.exitCode, space.calls, summary.calls], [2, 2, [], []]);
        assert.include(Array.join(space.stderr, '\n'), 'Unrecognized flag: --space');
        assert.include(Array.join(summary.stderr, '\n'), 'Unrecognized flag: --summary');
      });
    });

    it.effect('a missing project or title exits 2 with usage', () => {
      return Effect.gen(function* () {
        const project = yield* runTracker(EMPTY_PROJECT, ['create']);
        const title = yield* runTracker(EMPTY_PROJECT, ['create', 'T']);
        const emptyTitle = yield* runTracker(EMPTY_PROJECT, ['create', 'T', '']);

        assert.deepStrictEqual([project.exitCode, title.exitCode, emptyTitle.exitCode, title.calls], [2, 2, 2, []]);
        assert.include(Array.join(project.stderr, '\n'), 'Missing required argument: project');
        assert.include(Array.join(title.stderr, '\n'), 'Missing required argument: title');
      });
    });

    it.effect('a blank type or parent exits 2 with usage, asking the tracker nothing', () => {
      return Effect.gen(function* () {
        const type = yield* runTracker(EMPTY_PROJECT, ['create', 'T', 'Fix the login form', '--type', ' ']);
        const parent = yield* runTracker(EMPTY_PROJECT, ['create', 'T', 'Fix the login form', '--parent', 'T-1 ']);

        assert.deepStrictEqual([type.exitCode, parent.exitCode, type.calls, parent.calls], [2, 2, [], []]);
        assert.include(Array.join(type.stderr, '\n'), 'Invalid value for flag --type');
        assert.include(Array.join(parent.stderr, '\n'), 'Invalid value for flag --parent');
      });
    });
  });
});
