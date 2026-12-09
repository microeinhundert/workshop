import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { respondWith, scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, Path, pipe, type Schema, String } from 'effect';

import { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, refusal, releaseBody, releaseOn, REPOSITORY_URL, sentRequest, sentRequests, withGitHub } from '#tests/helpers/scripted-github.ts';

/**
 * The tag release-kit reads and writes in these cases.
 */
const TAG = 'widgets@1.3.0';

/**
 * The commit the tag points at.
 */
const COMMIT = 'c0ffee0000000000000000000000000000000001';

/**
 * The release pull request as the REST API answers it.
 */
const PULL_REQUEST_BODY = {
  base: {
    ref: 'main',
  },
  body: null,
  head: {
    ref: 'changeset-release/widgets',
  },
  number: 12,
  title: 'Release widgets',
};

/**
 * The release pull request as release-kit reads it.
 */
const PULL_REQUEST = {
  base: 'main',
  body: '',
  head: 'changeset-release/widgets',
  number: 12,
  title: 'Release widgets',
};

/**
 * The body a request was sent with, read as JSON.
 */
const sentJson = (request: Request) => {
  return Effect.promise((): Promise<Schema.Json> => {
    return request.json();
  });
};

layer(NodeServices.layer)('GitHub over REST: writes', (it) => {
  it.effect('creates a release with `make_latest` always explicit', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(201, releaseBody(releaseOn(TAG, 7)));
      });

      const release = yield* withGitHub((gitHub) => {
        return gitHub.createRelease({
          body: 'Notes',
          commit: COMMIT,
          draft: true,
          makeLatest: false,
          name: TAG,
          prerelease: false,
          tag: TAG,
        });
      }).pipe(overScriptedHttp(fetch));

      const request = sentRequest(fetch, 0);

      const body = yield* sentJson(request);

      assert.strictEqual(release.id, 7);
      assert.strictEqual(request.method, 'POST');
      assert.deepStrictEqual(body, {
        body: 'Notes',
        draft: true,
        make_latest: 'false',
        name: TAG,
        prerelease: false,
        tag_name: TAG,
        target_commitish: COMMIT,
      });
    });
  });

  it.effect('sends a Deployment status with its description bounded to GitHub’s 140 characters', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(201, {
          id: 1,
        });
      });

      yield* withGitHub((gitHub) => {
        return gitHub.createDeploymentStatus(9, {
          description: `Moving the dist-tag latest failed: ${String.repeat('npm ERR! 403 Forbidden. ', 10)}`,
          state: 'failure',
        });
      }).pipe(overScriptedHttp(fetch));

      const body = yield* sentJson(sentRequest(fetch, 0));

      assert.deepStrictEqual(body, {
        auto_inactive: true,
        description: `Moving the dist-tag latest failed: ${String.slice(String.repeat('npm ERR! 403 Forbidden. ', 10), 0, 104)}…`,
        state: 'failure',
      });
    });
  });

  it.effect('fails `TagAlreadyExists` where GitHub answers that the reference exists', () => {
    return Effect.gen(function* () {
      const failure = yield* withGitHub((gitHub) => {
        return gitHub.createTag({
          commit: COMMIT,
          name: TAG,
        });
      }).pipe(overScriptedHttp(refusal(422, 'Reference already exists')), Effect.flip);

      assert.strictEqual(failure._tag, 'TagAlreadyExists');
    });
  });

  it.effect('uploads an asset to the address the release names, failing `AssetAlreadyExists` on a 422', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'widgets-1.3.0.tgz': 'tarball',
      });

      const fetch = scriptedFetch((input) => {
        const url = new Request(input).url;

        if (pipe(url, String.startsWith('https://uploads.github.com/'))) {
          return Promise.resolve(
            jsonResponse(422, {
              errors: [
                {
                  code: 'already_exists',
                },
              ],
              message: 'Validation Failed',
            }),
          );
        }

        return Promise.resolve(jsonResponse(200, releaseBody(releaseOn(TAG, 7))));
      });

      const failure = yield* withGitHub((gitHub) => {
        return gitHub.uploadAsset(7, {
          file: path.join(root, 'widgets-1.3.0.tgz'),
          name: 'widgets-1.3.0.tgz',
        });
      }).pipe(overScriptedHttp(fetch), Effect.flip);

      const upload = sentRequest(fetch, 1);

      assert.strictEqual(failure._tag, 'AssetAlreadyExists');
      assert.strictEqual(upload.url, 'https://uploads.github.com/repos/acme/widgets/releases/7/assets?name=widgets-1.3.0.tgz');

      const uploaded = yield* Effect.promise(() => {
        return upload.text();
      });

      assert.strictEqual(uploaded, 'tarball');
    });
  });

  it.effect('fails a refusal of the token at once, naming the permission to grant', () => {
    return Effect.gen(function* () {
      const fetch = refusal(403, 'Resource not accessible by integration');

      const failure = yield* withGitHub((gitHub) => {
        return gitHub.createTag({
          commit: COMMIT,
          name: TAG,
        });
      }).pipe(overScriptedHttp(fetch), Effect.flip);

      deepStrictEqual(
        failure,
        GitHubRequestFailed.make({
          fix: "Grant the workflow token `contents: write` in the job's `permissions`, and check that `GITHUB_REPOSITORY` names the repository.",
          message: 'GitHub answered 403: Resource not accessible by integration, creating the tag widgets@1.3.0.',
        }),
      );
      assert.strictEqual(sentRequests(fetch).length, 1);
    });
  });

  it.effect('lists the open pull requests from a branch by its owner-qualified head', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(200, [PULL_REQUEST_BODY]);
      });

      const open = yield* withGitHub((gitHub) => {
        return gitHub.openPullRequests('changeset-release/widgets');
      }).pipe(overScriptedHttp(fetch));

      assert.deepStrictEqual(open, [PULL_REQUEST]);
      assert.strictEqual(sentRequest(fetch, 0).url, `${REPOSITORY_URL}/pulls?page=1&per_page=100&head=acme%3Achangeset-release%2Fwidgets&state=open`);
    });
  });

  it.effect('opens a pull request and updates one by its number', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return jsonResponse(201, PULL_REQUEST_BODY);
      });

      const opened = yield* withGitHub((gitHub) => {
        return gitHub.createPullRequest({
          base: 'main',
          body: 'Releases widgets 1.3.0.',
          head: 'changeset-release/widgets',
          title: 'Release widgets',
        });
      }).pipe(overScriptedHttp(fetch));

      yield* withGitHub((gitHub) => {
        return gitHub.updatePullRequest(12, {
          body: 'Releases widgets 1.3.1.',
          title: 'Release widgets',
        });
      }).pipe(overScriptedHttp(fetch));

      const created = yield* sentJson(sentRequest(fetch, 0));
      const updated = yield* sentJson(sentRequest(fetch, 1));

      assert.deepStrictEqual(opened, PULL_REQUEST);
      assert.deepStrictEqual([sentRequest(fetch, 0).method, sentRequest(fetch, 1).method, sentRequest(fetch, 1).url], ['POST', 'PATCH', `${REPOSITORY_URL}/pulls/12`]);
      assert.deepStrictEqual(created, {
        base: 'main',
        body: 'Releases widgets 1.3.0.',
        head: 'changeset-release/widgets',
        title: 'Release widgets',
      });
      assert.deepStrictEqual(updated, {
        body: 'Releases widgets 1.3.1.',
        title: 'Release widgets',
      });
    });
  });

  it.effect('fails a pull request GitHub Actions may not open, naming the permission', () => {
    return Effect.gen(function* () {
      const failure = yield* withGitHub((gitHub) => {
        return gitHub.createPullRequest({
          base: 'main',
          body: '',
          head: 'changeset-release/widgets',
          title: 'Release widgets',
        });
      }).pipe(overScriptedHttp(refusal(403, 'GitHub Actions is not permitted to create or approve pull requests.')), Effect.flip);

      assert.include(failure.fix, '`pull-requests: write`');
    });
  });
});
