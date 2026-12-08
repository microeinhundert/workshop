import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Fiber, FileSystem, Option, Path, pipe, Schema, String } from 'effect';
import { TestClock } from 'effect/testing';

import { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import { jsonResponse } from '#tests/helpers/json-response.ts';
import { overScriptedHttp, releaseBody, releaseOn, REPOSITORY_URL, sentRequest, withGitHub } from '#tests/helpers/scripted-github.ts';

/**
 * The site build these cases download.
 */
const SITE = 'acme-site-1.3.0-site.tar.gz';

/**
 * The release that carries {@link SITE}, its one asset, numbered `700` as `releaseBody` numbers them.
 */
const RELEASE = {
  ...releaseOn('site@1.3.0', 7),
  assets: [
    {
      digest: Option.none(),
      name: SITE,
    },
  ],
};

/**
 * The address GitHub redirects an asset's download to, on another host than the API.
 */
const STORAGE_URL = 'https://objects.example/acme-site-1.3.0-site.tar.gz?signature=s1';

/**
 * A GitHub that answers the release, and the asset's download with `answer`.
 */
const answeringAsset = (answer: (url: string) => Response) => {
  return scriptedFetch((input) => {
    const url = new Request(input).url;

    if (url === `${REPOSITORY_URL}/releases/7`) {
      return Promise.resolve(jsonResponse(200, releaseBody(RELEASE)));
    }

    return Promise.resolve(answer(url));
  });
};

/**
 * Downloads {@link SITE} into a temporary folder and reads what was written.
 */
const downloadedSite = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = yield* temporaryDirectory({});
  const file = path.join(folder, SITE);

  yield* withGitHub((gitHub) => {
    return gitHub.downloadAsset(7, SITE, file);
  });

  return yield* fileSystem.readFileString(file);
});

/**
 * One move of the test clock: real work settles, then a second passes.
 */
const aSecondLater = Effect.sleep(Duration.millis(2)).pipe(TestClock.withLive, Effect.andThen(TestClock.adjust(Duration.seconds(1))));

layer(NodeServices.layer)('GitHub over REST: Pages', (it) => {
  it.effect("follows the asset's redirect to another host without sending the token there", () => {
    return Effect.gen(function* () {
      const fetch = answeringAsset((url) => {
        if (pipe(url, String.startsWith('https://objects.example/'))) {
          return new Response('site build');
        }

        return new Response(null, {
          headers: {
            location: STORAGE_URL,
          },
          status: 302,
        });
      });

      const contents = yield* downloadedSite().pipe(overScriptedHttp(fetch));

      assert.strictEqual(contents, 'site build');
      assert.strictEqual(sentRequest(fetch, 1).redirect, 'manual');
      assert.isTrue(sentRequest(fetch, 1).headers.has('authorization'));
      assert.strictEqual(sentRequest(fetch, 2).url, STORAGE_URL);
      assert.isFalse(sentRequest(fetch, 2).headers.has('authorization'));
    });
  });

  it.effect('writes an asset whose download outlasts the 30 seconds of an answer', () => {
    return Effect.gen(function* () {
      const body = new TransformStream<Uint8Array, Uint8Array>();
      const sending = body.writable.getWriter();

      const fetch = answeringAsset(() => {
        return new Response(body.readable);
      });

      const download = yield* downloadedSite().pipe(overScriptedHttp(fetch), Effect.forkChild);

      yield* Effect.promise(() => {
        return sending.write(new TextEncoder().encode('site '));
      });

      yield* Effect.repeat(aSecondLater, {
        times: 45,
      });

      yield* Effect.promise(() => {
        return sending.write(new TextEncoder().encode('build'));
      });

      yield* Effect.promise(() => {
        return sending.close();
      });

      const contents = yield* Fiber.join(download);

      assert.strictEqual(contents, 'site build');
    });
  });

  it.effect('fails a download GitHub breaks off midway as one a rerun clears', () => {
    return Effect.gen(function* () {
      const body = new TransformStream<Uint8Array, Uint8Array>();
      const sending = body.writable.getWriter();

      const fetch = answeringAsset(() => {
        return new Response(body.readable);
      });

      const download = yield* downloadedSite().pipe(overScriptedHttp(fetch), Effect.flip, Effect.forkChild);

      yield* Effect.promise(() => {
        return sending.write(new TextEncoder().encode('site '));
      });

      yield* Effect.promise(() => {
        return sending.abort(new Error('connection reset'));
      });

      const failure = yield* Fiber.join(download);

      assert.strictEqual(failure._tag, 'GitHubRequestFailed');
      assert.strictEqual(Schema.is(GitHubRequestFailed)(failure) ? failure.fix : '', 'Rerun the job once GitHub answers again.');
      assert.include(failure.message, `GitHub broke off its answer, downloading ${SITE} from GitHub Release 7`);
      assert.notInclude(failure.message, 'tries');
      assert.include(failure.message, 'release-kit did not try it again, since GitHub had begun its answer');
    });
  });
});
