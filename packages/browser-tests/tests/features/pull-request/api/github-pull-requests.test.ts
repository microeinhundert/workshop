import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { PullRequests } from '#src/features/pull-request/api/github-pull-requests.ts';
import { fakeGitHubCli } from '#tests/helpers/fake-github-cli.ts';

layer(NodeServices.layer)('Pull requests', (it) => {
  it.effect("reads the title, body, head commit and diff of a pull request through GitHub's REST API", () => {
    return Effect.gen(function* () {
      const gh = yield* fakeGitHubCli([]);

      const pullRequests = yield* gh.provide(PullRequests.make);
      const pullRequest = yield* pullRequests.read(12);
      const received = yield* gh.calls;

      assert.deepStrictEqual(pullRequest, {
        body: 'Rewords the README.',
        diff: 'diff --git a/README.md b/README.md\n',
        headCommit: 'abc1234',
        number: 12,
        title: 'Reword the README',
      });
      assert.deepStrictEqual(received, ['api repos/{owner}/{repo}/pulls/12', 'api repos/{owner}/{repo}/pulls/12 --header Accept: application/vnd.github.diff']);
    });
  });

  it.effect('reads a pull request without a description as one with an empty body', () => {
    return Effect.gen(function* () {
      const gh = yield* fakeGitHubCli([], {
        body: null,
      });

      const pullRequests = yield* gh.provide(PullRequests.make);
      const pullRequest = yield* pullRequests.read(12);

      assert.strictEqual(pullRequest.body, '');
    });
  });
});
