import { assert, layer } from '@effect/vitest';
import { printedText, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { hookPayloadOf, sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { WORKTREE_HEALTH_CONSTRUCTOR } from '#src/features/worktree/lib/worktree-health-constructor.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { fakeCodeGraphCheckout, RECORDED_ARGUMENTS } from '#tests/helpers/fake-codegraph.ts';
import { repositoryWithWorktree } from '#tests/helpers/git-checkout.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { bashIn } from '#tests/helpers/protected-project.ts';
import { toolCallContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A free-space limit no disk has less than, so the disk check of `worktree-health` passes.
 */
const NO_LIMIT = {
  lowDisk: '1 B',
};

layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Explain command as a dry run', (it) => {
  it.effect('leaves a linked worktree unmarked, so the first hook call from it still runs the session-start checks', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { main, worktree } = yield* repositoryWithWorktree(true);

      yield* writeFiles(main, {
        'harness.config.json': {
          policies: [
            {
              id: 'worktree-health',
              options: NO_LIMIT,
              use: 'worktree-health',
            },
          ],
        },
      });

      yield* runHarnessKit(['explain'], hookPayloadOf(bashIn(worktree, 'git status'))).pipe(inProject(main));
      const printed = yield* TestConsole.logLines;
      const marks = yield* fileSystem.exists(path.join(main, '.git', 'worktrees', 'agent', 'harness-kit'));
      const hooked = yield* toolCallContext(WORKTREE_HEALTH_CONSTRUCTOR, worktree, NO_LIMIT);

      assert.include(printedText(printed), `- worktree-health adds context`);
      assert.isFalse(marks);
      assert.include(hooked, `This worktree (${worktree}) is at`);
    });
  });

  it.effect('runs no codegraph command for a session start it explains, and says the index would be synced', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* fakeCodeGraphCheckout({
        exitCode: 0,
        output: 'Synced',
      });

      yield* writeFiles(root, {
        'harness.config.json': {
          policies: [
            {
              id: 'codegraph',
              use: 'codegraph',
            },
          ],
        },
      });

      yield* runHarnessKit(['explain'], hookPayloadOf(sessionStartIn(root))).pipe(inProject(root));
      const printed = yield* TestConsole.logLines;
      const ran = yield* fileSystem.exists(path.join(root, RECORDED_ARGUMENTS));

      assert.include(printedText(printed), '- codegraph adds context');
      assert.isFalse(ran);
    });
  });
});
