import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, type Schema } from 'effect';

import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { WORK_SAVED_CONSTRUCTOR } from '#src/features/work-saved/lib/work-saved-constructor.ts';
import { clonedRepository } from '#tests/helpers/git-repositories.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { stopIn } from '#tests/helpers/stop-answers.ts';

/**
 * A stop of the session in the given working copy, its transcript outside it.
 */
export const stopOutside = Effect.fnUntraced(function* (root: string) {
  const transcripts = yield* temporaryDirectory({
    'transcript.jsonl': '',
  });

  return stopIn(root, transcripts);
});

/**
 * The work-saved Policy's answer to a stop in the given working copy, with the given options, run as the kit runs a
 * configured Policy in that folder.
 */
export const workSavedAnswer = Effect.fnUntraced(function* (root: string, options: Schema.Json = {}) {
  const rule = yield* Effect.fromResult(
    WORK_SAVED_CONSTRUCTOR.requireRule(options, {
      id: PolicyIdSchema.make('work-saved'),
    }),
  );

  const stop = yield* stopOutside(root);

  return yield* rule.run(stop).pipe(placedAt(root));
});

/**
 * A clone of a repository with a branch `feature/login` checked out, which the session touched, and a stop in it.
 */
export const touchedFeatureBranch = Effect.gen(function* () {
  const repository = yield* clonedRepository();
  yield* git(repository.root, ['checkout', '--quiet', '-b', 'feature/login']);
  const stop = yield* stopOutside(repository.root);
  yield* recordTouch(stop, repository.root);

  return repository;
});
