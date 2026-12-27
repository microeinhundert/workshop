import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Option } from 'effect';

import { GitReads } from '#src/features/git/api/git-reads.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { PULL_REQUEST_CONSTRUCTOR } from '#src/features/pull-request/lib/pull-request-constructor.ts';
import { pullRequestRuleWith } from '#src/features/pull-request/lib/pull-request-rule.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { clonedRepository } from '#tests/helpers/git-repositories.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { SILENT_GIT } from '#tests/helpers/silent-git.ts';
import { stopIn } from '#tests/helpers/stop-answers.ts';

layer(SESSION_STATE_LAYER)('pull-request rule on injected git reads', (it) => {
  it.effect('a stop on git reads that give no answer fails with the read failure', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();
      yield* git(root, ['checkout', '--quiet', '-b', 'feature/login']);

      const transcripts = yield* temporaryDirectory({
        'transcript.jsonl': '',
      });

      const stop = stopIn(root, transcripts);
      yield* recordTouch(stop, root);

      const options = yield* Effect.fromResult(
        PULL_REQUEST_CONSTRUCTOR.decodeOptions({
          body: false,
          currency: false,
        }),
      );

      const rule = pullRequestRuleWith(options, {
        configFolder: Option.none(),
        failMode: PULL_REQUEST_CONSTRUCTOR.failMode,
        id: PolicyIdSchema.make('pull-request'),
        override: Option.none(),
        timeout: PULL_REQUEST_CONSTRUCTOR.timeoutFor({}),
      });

      const failure = yield* rule(stop).pipe(Effect.provideService(GitReads, SILENT_GIT), placedAt(root), Effect.flip);

      assert.include(failure.message, 'spawn git ENOENT');
    }).pipe(withEnvironment({}));
  });
});
