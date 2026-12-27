import { assert, layer } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect, Function, Option } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { GitHubRequestFailed, GitHubUploadAltered } from '#src/shared/model/github-failures.ts';
import { LIVE_PLATFORM } from '#tests/helpers/live-contracts.ts';
import { BEYOND_BUFFERS, DISCARDED, requestsOf, SMALL_DIGEST, smallFile, sparseFile, UPLOADED, uploadTo } from '#tests/helpers/upload-case.ts';
import { answerAsset, answerJson, recordingServer, takeUpload, uploadServer } from '#tests/helpers/upload-server.ts';

layer(LIVE_PLATFORM)("GitHub release assets: GitHub's answers", (it) => {
  it.effect('deletes an asset GitHub recorded with another digest and fails naming both', () => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onUpload: Function.constant(
          answerAsset({
            digest: 'sha256:0bad',
            size: 7,
          }),
        ),
      });

      const file = yield* smallFile;

      const failure = yield* uploadTo(server.origin, file).pipe(Effect.flip);
      const requests = yield* requestsOf(server);

      deepStrictEqual(
        failure,
        GitHubRequestFailed.make({
          fix: 'Rerun the job, which uploads the file again; should it happen again, check what stands between the machine and GitHub, such as a proxy.',
          message: `GitHub recorded widgets-1.3.0.zip as uploaded with 7 bytes and sha256:0bad, but release-kit sent 7 bytes with ${SMALL_DIGEST}, so release-kit deleted it.`,
          reason: GitHubUploadAltered.make({}),
        }),
      );
      assert.deepStrictEqual(requests, DISCARDED);
    });
  });

  it.effect('has a person delete an altered asset it may not delete, since the next run would count it', () => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onDelete: Function.constant(
          answerJson(403, {
            message: 'Forbidden',
          }),
        ),
        onUpload: Function.constant(
          answerAsset({
            digest: 'sha256:0bad',
            size: 7,
          }),
        ),
      });

      const file = yield* smallFile;

      const failure = yield* uploadTo(server.origin, file).pipe(Effect.flip);

      deepStrictEqual(
        failure,
        GitHubRequestFailed.make({
          fix: 'Delete the asset widgets-1.3.0.zip from its GitHub Release by hand before you rerun the job, since a run takes it as attached.',
          message: `GitHub recorded widgets-1.3.0.zip as uploaded with 7 bytes and sha256:0bad, but release-kit sent 7 bytes with ${SMALL_DIGEST}. It could not be deleted: GitHub answered 403: Forbidden, deleting release asset 700.`,
          reason: GitHubUploadAltered.make({}),
        }),
      );
    });
  });

  it.effect.each([
    {
      facts: {
        size: 6,
      },
      title: 'another size',
    },
    {
      facts: {
        size: 7,
        state: 'starter',
      },
      title: 'a state other than `uploaded`',
    },
  ])('deletes an asset GitHub recorded with $title', ({ facts }) => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onUpload: Function.constant(answerAsset(facts)),
      });

      const file = yield* smallFile;

      const failure = yield* uploadTo(server.origin, file).pipe(Effect.flip);
      const requests = yield* requestsOf(server);

      assert.strictEqual(failure._tag, 'GitHubRequestFailed');
      assert.deepStrictEqual(requests, DISCARDED);
    });
  });

  it.effect('takes an asset of the size sent where GitHub records no digest', () => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onUpload: Function.constant(
          answerAsset({
            size: 7,
          }),
        ),
      });

      const file = yield* smallFile;

      const asset = yield* uploadTo(server.origin, file);
      const requests = yield* requestsOf(server);

      assert.deepStrictEqual(asset.digest, Option.none());
      assert.deepStrictEqual(requests, UPLOADED);
    });
  });

  it.effect('sends neither the file nor the token where an upload is redirected to', () => {
    return Effect.gen(function* () {
      const other = yield* recordingServer(Function.constant(takeUpload));

      const server = yield* uploadServer({
        onUpload: Function.constant(
          Effect.succeed(
            HttpServerResponse.redirect(`${other.origin}/elsewhere`, {
              status: 307,
            }),
          ),
        ),
      });

      const file = yield* smallFile;

      const failure = yield* uploadTo(server.origin, file).pipe(Effect.flip);
      const elsewhere = yield* other.seen;

      assert.include(failure.message, 'GitHub answered 307');
      assert.notInclude(failure.message, 'ghs_scripted');
      assert.deepStrictEqual(elsewhere, []);
    });
  });

  it.effect('tells a name that is taken from any other refusal, which it reads while the file is still sent', () => {
    return Effect.gen(function* () {
      const file = yield* smallFile;
      const largeFile = yield* sparseFile(BEYOND_BUFFERS);

      const taken = yield* uploadServer({
        onUpload: Function.constant(
          answerJson(422, {
            errors: [
              {
                code: 'already_exists',
                field: 'name',
                resource: 'ReleaseAsset',
              },
            ],
            message: 'Validation Failed',
          }),
        ),
      });

      const refused = yield* uploadServer({
        onUpload: Function.constant(
          answerJson(422, {
            message: 'size must be less than 2147483648',
          }),
        ),
      });

      const nameTaken = yield* uploadTo(taken.origin, file).pipe(Effect.flip);
      const tooLarge = yield* uploadTo(refused.origin, largeFile).pipe(Effect.flip);

      assert.strictEqual(nameTaken._tag, 'AssetAlreadyExists');
      assert.strictEqual(tooLarge.message, 'GitHub answered 422: size must be less than 2147483648, uploading widgets-1.3.0.zip to GitHub Release 7.');
    });
  });
});
