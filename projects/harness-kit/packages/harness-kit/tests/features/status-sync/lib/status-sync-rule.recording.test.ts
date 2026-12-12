import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Array, Effect } from 'effect';

import { sessionTouches } from '#src/features/session/lib/touches.ts';
import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { bashAfter, bashBefore } from '#tests/helpers/hand-off-checks.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { statusWorld } from '#tests/helpers/status-sync-world.ts';

layer(SESSION_STATE_LAYER)('status-sync recording', (it) => {
  it.effect(
    'gh pr ready records the branch, and recording makes no forge or tracker call',
    () => {
      return Effect.gen(function* () {
        const world = yield* statusWorld({
          calls: (root) => {
            return [bashAfter('gh pr ready 7', root)];
          },
          touched: false,
        });

        const touches = yield* sessionTouches(world.stop);

        assert.deepStrictEqual(
          Array.map(touches, (touch) => {
            return touch.branch;
          }),
          ['feature/hap-12-login'],
        );
        assert.deepStrictEqual([world.asked, world.trackerCalls], [['feature/hap-12-login'], []]);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a push records the branch; a read such as git log records nothing',
    () => {
      return Effect.gen(function* () {
        const pushed = yield* statusWorld({
          calls: (root) => {
            return [bashAfter('git push -u origin HEAD', root)];
          },
          touched: false,
        });

        const read = yield* statusWorld({
          calls: (root) => {
            return [bashAfter('git log --oneline && echo "gh pr ready"', root)];
          },
          touched: false,
        });

        const pushedTouches = yield* sessionTouches(pushed.stop);
        const readTouches = yield* sessionTouches(read.stop);

        assert.strictEqual(pushedTouches.length, 1);
        assert.deepStrictEqual(readTouches, []);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a merge records the branch before it runs, since --delete-branch switches it away; before it runs, a push records nothing',
    () => {
      return Effect.gen(function* () {
        const merged = yield* statusWorld({
          calls: (root) => {
            return [bashBefore('gh pr merge 7 --merge --delete-branch', root)];
          },
          touched: false,
        });

        const pushed = yield* statusWorld({
          calls: (root) => {
            return [bashBefore('git push', root)];
          },
          touched: false,
        });

        const mergedTouches = yield* sessionTouches(merged.stop);
        const pushedTouches = yield* sessionTouches(pushed.stop);

        assert.strictEqual(mergedTouches.length, 1);
        assert.deepStrictEqual(pushedTouches, []);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'an epic branch records nothing',
    () => {
      return Effect.gen(function* () {
        const world = yield* statusWorld({
          branch: 'epic/hap-1-search',
          calls: (root) => {
            return [bashAfter('git push', root)];
          },
          touched: false,
        });

        const touches = yield* sessionTouches(world.stop);

        assert.deepStrictEqual(touches, []);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
