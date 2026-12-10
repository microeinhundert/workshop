import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { failing, printing, type StartedProcess } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { Effect, Match, Ref } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedGitHub, refusal, REPOSITORY_URL, sentRequest, sentRequests, withGitHub } from '#tests/helpers/scripted-github.ts';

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
});
