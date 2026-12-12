import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Option, pipe, String } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { handOffRule } from '#tests/helpers/hand-off-checks.ts';
import { comment, CURRENT, currentAnswerUnder, currentRequest, pushedWork } from '#tests/helpers/pull-request-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('pull request current: who finishes and how', (it) => {
  it.effect(
    'finishAuthors names who may finish: a bot login, the author token, and not an author left out of the list',
    () => {
      return Effect.gen(function* () {
        // A check blocks once per state, so each case works in a clone of its own.
        const decisions = yield* Effect.forEach(
          [
            {
              author: 'ci-bot',
              authors: ['ci-bot'],
            },
            {
              author: 'ada',
              authors: ['author', 'ci-bot'],
            },
            {
              author: 'ada',
              authors: ['ci-bot'],
            },
            {
              author: 'ci-bot',
              authors: ['author'],
            },
          ],
          Effect.fnUntraced(function* (finish) {
            const { head, root } = yield* pushedWork();

            const answer = yield* currentAnswerUnder(
              root,
              Option.some(
                currentRequest(head, {
                  draft: true,
                  finish: Option.some(comment(`<!-- harness-finish -->\nready ${pipe(head, String.slice(0, 7))}`, finish.author)),
                }),
              ),
              {
                ...CURRENT,
                currency: {
                  finishAuthors: finish.authors,
                },
              },
            );

            return answer.decision._tag;
          }),
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(decisions, ['BlockStop', 'BlockStop', 'Allow', 'Allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'finishPattern reads the head from its sha group, in place of the marker and line rule',
    () => {
      return Effect.gen(function* () {
        const { head, root } = yield* pushedWork();
        const short = pipe(head, String.slice(0, 7));

        const options = {
          ...CURRENT,
          currency: {
            finishPattern: '^Verdict: (?<sha>[0-9a-f]+) is done$',
          },
        };

        const decisions = yield* Effect.forEach(
          [`Verdict: ${short} is done`, 'Verdict: 0000000 is done', `<!-- harness-finish -->\nready ${short}`],
          (body) => {
            return Effect.map(
              currentAnswerUnder(
                root,
                Option.some(
                  currentRequest(head, {
                    draft: true,
                    finish: Option.some(comment(body)),
                  }),
                ),
                options,
              ),
              (answer) => {
                return answer.decision._tag;
              },
            );
          },
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(decisions, ['BlockStop', 'Allow', 'Allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect('config check refuses a finishPattern without a sha group, or one that does not compile', () => {
    return Effect.gen(function* () {
      const failures = yield* Effect.forEach(
        ['^ready (\\w+)$', 'ready (?<sha>'],
        (finishPattern) => {
          return Effect.flip(
            handOffRule('pull-request', {
              currency: {
                finishPattern,
              },
            }),
          );
        },
        {
          concurrency: 1,
        },
      );

      assert.include(failures[0]?.message, 'sha');
      assert.include(failures[1]?.message, 'regular expression');
    });
  });
});
