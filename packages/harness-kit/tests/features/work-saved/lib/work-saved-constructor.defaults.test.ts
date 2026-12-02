import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect } from 'effect';

import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { WORK_SAVED_CONSTRUCTOR } from '#src/features/work-saved/lib/work-saved-constructor.ts';
import { clonedRepository } from '#tests/helpers/git-repositories.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';
import { blockText, stopIn } from '#tests/helpers/stop-answers.ts';

/**
 * The work-saved Policy's answer, with its default options, to a stop in the given working copy after the session
 * touched the branch checked out there and left a file uncommitted.
 */
const answerOnTouchedBranch = Effect.fnUntraced(function* (root: string) {
  const transcripts = yield* temporaryDirectory({
    'transcript.jsonl': '',
  });

  const stop = stopIn(root, transcripts);
  yield* recordTouch(stop, root);
  yield* writeFiles(root, {
    'notes.md': 'draft',
  });

  const rule = yield* Effect.fromResult(
    WORK_SAVED_CONSTRUCTOR.requireRule(
      {},
      {
        id: PolicyIdSchema.make('work-saved'),
      },
    ),
  );

  return yield* rule.run(stop).pipe(placedAt(root));
});

layer(SESSION_STATE_LAYER)('work-saved defaults', (it) => {
  it.effect('spares by default the branch origin/HEAD names, neither main nor master, and judges main there', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();
      yield* git(root, ['checkout', '--quiet', '-b', 'trunk']);
      yield* git(root, ['push', '--quiet', '-u', 'origin', 'trunk']);
      yield* git(root, ['remote', 'set-head', 'origin', 'trunk']);

      const onTrunk = yield* answerOnTouchedBranch(root);

      yield* git(root, ['stash', '--quiet', '--include-untracked']);
      yield* git(root, ['checkout', '--quiet', 'main']);

      const onMain = yield* answerOnTouchedBranch(root);

      assert.strictEqual(onTrunk._tag, 'Allow');
      assert.include(blockText(onMain), 'main');
    }).pipe(withEnvironment({}));
  });
});
