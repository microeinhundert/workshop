import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { answerNext, type FetchStub, respondWith } from '@microeinhundert/test-kit';
import { Array, Clock, Effect, Ref, String } from 'effect';

import { answerOutagesAlternating } from '#tests/helpers/alternating-outages.ts';
import { secondsFromFirst, TRANSIENT_TRY_SECONDS, withRetriesElapsed } from '#tests/helpers/elapsed-retries.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { JOB_ENVIRONMENT, overScriptedHttp, refusal, releaseBody, releaseOn, SCRIPTED_REPOSITORY, sentRequest, sentRequests, withGitHub } from '#tests/helpers/scripted-github.ts';

/**
 * The tag these cases release.
 */
const TAG = 'widgets@1.3.0';

/**
 * A GitHub that knows the repository's default branch.
 */
const answeringBranch = () => {
  return respondWith(() => {
    return jsonResponse(200, {
      default_branch: 'main',
    });
  });
};

/**
 * Reads the default branch, the simplest read.
 */
const readBranch = withGitHub((gitHub) => {
  return gitHub.defaultBranch;
});

/**
 * Answers the next request of a scripted GitHub with a status and headers.
 */
const answerNextWith = (fetch: FetchStub, status: number, headers: { readonly [Name in string]: string } = {}) => {
  answerNext(fetch, () => {
    return Promise.resolve(
      jsonResponse(
        status,
        {
          message: 'Not now',
        },
        headers,
      ),
    );
  });
};

// A test clock per case: on a shared one, every case would start where the pauses of the ones before it left off, and a
// reset written as a fixed second would be past by then.
layer(NodeServices.layer, {
  buildPerTest: true,
})('GitHub over REST: the retry protocol', (it) => {
  it.effect('gives a read up after five tries, pausing 2, 4, 8 and 16 seconds between them', () => {
    return Effect.gen(function* () {
      const fetch = refusal(503, 'Service Unavailable');
      const sentAt = yield* Ref.make<readonly number[]>([]);

      const failure = yield* withRetriesElapsed(readBranch.pipe(overScriptedHttp(fetch, JOB_ENVIRONMENT, sentAt), Effect.flip));

      assert.strictEqual(failure._tag, 'GitHubRequestFailed');
      assert.include(failure.message, 'after up to 5 tries');
      assert.include(failure.fix, 'Rerun the job');
      const sent = yield* Ref.get(sentAt);

      assert.deepStrictEqual(secondsFromFirst(sent), TRANSIENT_TRY_SECONDS);
    });
  });

  it.effect('gives a read up after five tries in all where 503s alternate with silences', () => {
    return Effect.gen(function* () {
      const fetch = answeringBranch();
      const sentAt = yield* Ref.make<readonly number[]>([]);

      answerOutagesAlternating(fetch);

      const failure = yield* withRetriesElapsed(readBranch.pipe(overScriptedHttp(fetch, JOB_ENVIRONMENT, sentAt), Effect.flip));

      assert.strictEqual(failure._tag, 'GitHubRequestFailed');
      assert.include(failure.fix, 'Rerun the job');
      const sent = yield* Ref.get(sentAt);

      assert.strictEqual(sent.length, 5);
    });
  });

  it.effect('waits as long as `Retry-After` asks before the next try of a read', () => {
    return Effect.gen(function* () {
      const fetch = answeringBranch();
      const sentAt = yield* Ref.make<readonly number[]>([]);

      answerNextWith(fetch, 503, {
        'retry-after': '10',
      });

      const branch = yield* withRetriesElapsed(readBranch.pipe(overScriptedHttp(fetch, JOB_ENVIRONMENT, sentAt)));

      assert.strictEqual(branch, 'main');
      const sent = yield* Ref.get(sentAt);

      assert.deepStrictEqual(secondsFromFirst(sent), [0, 10]);
    });
  });

  it.effect('waits for a spent rate limit to reset before the next try of a read', () => {
    return Effect.gen(function* () {
      const fetch = answeringBranch();
      const sentAt = yield* Ref.make<readonly number[]>([]);
      const now = yield* Clock.currentTimeMillis;

      answerNextWith(fetch, 403, {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': `${Math.floor(now / 1000) + 20}`,
      });

      const branch = yield* withRetriesElapsed(readBranch.pipe(overScriptedHttp(fetch, JOB_ENVIRONMENT, sentAt)));

      assert.strictEqual(branch, 'main');
      const sent = yield* Ref.get(sentAt);

      assert.deepStrictEqual(secondsFromFirst(sent), [0, 20]);
    });
  });

  it.effect.each([
    {
      after: 'e0',
      form: 'with an exponent',
    },
    {
      after: '.',
      form: 'with a point at its end',
    },
    {
      after: '.5',
      form: 'with half a second',
    },
  ])('waits its ordinary pause where the reset of a spent rate limit is written $form, which GitHub never does', ({ after }) => {
    return Effect.gen(function* () {
      const fetch = answeringBranch();
      const sentAt = yield* Ref.make<readonly number[]>([]);
      const now = yield* Clock.currentTimeMillis;

      answerNextWith(fetch, 403, {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String.concat(`${Math.floor(now / 1000) + 20}`, after),
      });

      yield* withRetriesElapsed(readBranch.pipe(overScriptedHttp(fetch, JOB_ENVIRONMENT, sentAt)));

      const sent = yield* Ref.get(sentAt);

      assert.deepStrictEqual(secondsFromFirst(sent), Array.take(TRANSIENT_TRY_SECONDS, 2));
    });
  });

  it.effect('gives a read up at once where GitHub asks to wait longer than a minute, naming the rerun', () => {
    return Effect.gen(function* () {
      const fetch = answeringBranch();

      answerNextWith(fetch, 503, {
        'retry-after': '3600',
      });

      const failure = yield* withRetriesElapsed(readBranch.pipe(overScriptedHttp(fetch), Effect.flip));

      assert.strictEqual(failure._tag, 'GitHubRequestFailed');
      assert.include(failure.fix, 'Rerun the job');
      assert.lengthOf(sentRequests(fetch), 1);
    });
  });

  it.effect('sends a create once where GitHub answers 502, since it may have made it, and names the rerun', () => {
    return Effect.gen(function* () {
      const fetch = refusal(502, 'Bad Gateway');

      const failure = yield* withRetriesElapsed(
        withGitHub((gitHub) => {
          return gitHub.createRelease({
            body: 'Notes',
            commit: 'c0ffee0000000000000000000000000000000001',
            draft: true,
            makeLatest: false,
            name: TAG,
            prerelease: false,
            tag: TAG,
          });
        }).pipe(overScriptedHttp(fetch), Effect.flip),
      );

      assert.strictEqual(failure._tag, 'GitHubRequestFailed');
      assert.include(failure.fix, 'Rerun the job');
      assert.lengthOf(sentRequests(fetch), 1);
    });
  });

  it.effect('retries an update, which sets the same fields again, where GitHub answers 502', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(200, releaseBody(releaseOn(TAG, 7)));
      });

      answerNextWith(fetch, 502);

      const release = yield* withRetriesElapsed(
        withGitHub((gitHub) => {
          return gitHub.publishRelease(7, {
            makeLatest: true,
            prerelease: false,
          });
        }).pipe(overScriptedHttp(fetch)),
      );

      assert.strictEqual(release.id, 7);
      assert.lengthOf(sentRequests(fetch), 2);
    });
  });

  it.effect('stops a request GitHub does not answer within 30 seconds, and tries it again', () => {
    return Effect.gen(function* () {
      const fetch = answeringBranch();
      const sentAt = yield* Ref.make<readonly number[]>([]);

      answerNext(fetch, () => {
        return Promise.withResolvers<Response>().promise;
      });

      const branch = yield* withRetriesElapsed(readBranch.pipe(overScriptedHttp(fetch, JOB_ENVIRONMENT, sentAt)));

      assert.strictEqual(branch, 'main');
      const sent = yield* Ref.get(sentAt);

      assert.deepStrictEqual(secondsFromFirst(sent), [0, 32]);
    });
  });

  it.effect('stops reading a body GitHub does not finish within 30 seconds, naming the rerun', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response(new ReadableStream(), {
          status: 200,
        });
      });

      const failure = yield* withRetriesElapsed(readBranch.pipe(overScriptedHttp(fetch), Effect.flip));

      assert.strictEqual(failure._tag, 'GitHubRequestFailed');
      assert.include(failure.fix, 'Rerun the job');
      assert.notInclude(failure.message, 'tries');
      assert.include(failure.message, 'release-kit did not try it again, since GitHub had begun its answer');
    });
  });

  it.effect('joins the API address and the path with one slash where `GITHUB_API_URL` ends in one', () => {
    return Effect.gen(function* () {
      const fetch = answeringBranch();

      yield* readBranch.pipe(
        overScriptedHttp(fetch, {
          ...JOB_ENVIRONMENT,
          GITHUB_API_URL: 'https://github.example/api/v3/',
        }),
      );

      assert.strictEqual(sentRequest(fetch, 0).url, `https://github.example/api/v3/repos/${SCRIPTED_REPOSITORY}`);
    });
  });
});
