import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, printing, respondWith, type StartedProcess } from '@microeinhundert/test-kit';
import { Effect, Match, Ref } from 'effect';

import { refusalText } from '#tests/helpers/approval-scenario.ts';
import { withRetriesElapsed } from '#tests/helpers/elapsed-retries.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedGitHub, refusal, releaseBody, releaseOn, REPOSITORY_URL, sentRequest, sentRequests, withGitHub } from '#tests/helpers/scripted-github.ts';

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
 * A maintainer's machine signed in to `gh`, in a checkout whose `origin` is `acme/widgets` over SSH.
 */
const signedInCheckout = (line: string) => {
  return Match.value(line).pipe(
    Match.when('gh auth token', () => {
      return printing('gho_maintainer\n');
    }),
    Match.when('git remote get-url origin', () => {
      return printing('git@github.com:acme/widgets.git\n');
    }),
    Match.orElse(() => {
      return failing('unexpected command');
    }),
  );
};

layer(NodeServices.layer)("GitHub over REST on a maintainer's machine", (it) => {
  it.effect("takes the repository from the checkout's origin and the token from `gh auth token` where neither is set", () => {
    return Effect.gen(function* () {
      const fetch = answeringBranch();

      const branch = yield* readBranch.pipe(
        overScriptedGitHub({
          env: {},
          fetch,
          processes: signedInCheckout,
        }),
      );

      const request = sentRequest(fetch, 0);

      assert.strictEqual(branch, 'main');
      assert.strictEqual(request.url, REPOSITORY_URL);
      assert.strictEqual(request.headers.get('authorization'), 'Bearer gho_maintainer');
    });
  });

  it.effect('reads neither origin nor `gh` in a GitHub Actions job, and fails naming `GITHUB_REPOSITORY`', () => {
    return Effect.gen(function* () {
      const fetch = answeringBranch();
      const started = yield* Ref.make<readonly StartedProcess[]>([]);

      const failure = yield* readBranch.pipe(
        overScriptedGitHub({
          env: {
            GITHUB_ACTIONS: 'true',
          },
          fetch,
          processes: signedInCheckout,
          started,
        }),
        Effect.flip,
      );

      const processes = yield* Ref.get(started);

      assert.include(failure.message, 'GITHUB_REPOSITORY');
      assert.deepStrictEqual(processes, []);
      assert.deepStrictEqual(sentRequests(fetch), []);
    });
  });

  it.effect('fails naming both variables to export where the checkout has no GitHub origin', () => {
    return Effect.gen(function* () {
      const fetch = answeringBranch();

      const failure = yield* readBranch.pipe(
        overScriptedGitHub({
          env: {},
          fetch,
        }),
        Effect.flip,
      );

      assert.include(failure.fix, 'GITHUB_REPOSITORY=<owner>/<name>');
      assert.include(failure.fix, 'GITHUB_TOKEN');
      assert.deepStrictEqual(sentRequests(fetch), []);
    });
  });

  it.effect("gives a refusal a fix about the maintainer's token, not the workflow's `permissions`", () => {
    return Effect.gen(function* () {
      const fetch = refusal(403, 'Resource not accessible by personal access token');

      const failure = yield* withGitHub((gitHub) => {
        return gitHub.dispatchWorkflow({
          ref: 'main',
          workflow: 'widgets-release.yml',
        });
      }).pipe(
        overScriptedGitHub({
          env: {},
          fetch,
          processes: signedInCheckout,
        }),
        Effect.flip,
      );

      assert.notInclude(failure.fix, 'permissions');
      assert.include(failure.fix, 'token');
    });
  });

  it.effect.each([
    {
      fetch: refusal(503, 'Service unavailable'),
      fix: 'Run the command again once GitHub answers again; it goes on from what GitHub has.',
      title: 'does not answer',
    },
    {
      fetch: respondWith(() => {
        return jsonResponse(200, {});
      }),
      fix: 'Run the command again; should GitHub keep answering so, report it to release-kit with this message.',
      title: 'answers what release-kit cannot read',
    },
  ])('has the person run the command again, not a job, where GitHub $title', ({ fetch, fix }) => {
    return Effect.gen(function* () {
      const failure = yield* readBranch.pipe(
        overScriptedGitHub({
          env: {},
          fetch,
          processes: signedInCheckout,
        }),
        withRetriesElapsed,
        Effect.flip,
      );

      assert.strictEqual(failure.fix, fix);
    });
  });

  it.effect('has the person look at the file and run the command again where a file to upload is not there', () => {
    return Effect.gen(function* () {
      const exit = yield* withGitHub((gitHub) => {
        return gitHub.uploadAsset(7, {
          file: '/nowhere/widgets.zip',
          name: 'widgets.zip',
        });
      }).pipe(
        overScriptedGitHub({
          env: {},
          fetch: respondWith(() => {
            return jsonResponse(200, releaseBody(releaseOn('widgets@1.3.0', 7)));
          }),
          processes: signedInCheckout,
        }),
        Effect.exit,
      );

      assert.include(refusalText(exit), 'Check that this user can read and write the file, then run the command again.');
    });
  });
});
