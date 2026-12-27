import { assert, layer } from '@effect/vitest';
import { Effect, Function } from 'effect';
import { HttpServerResponse } from 'effect/http';

import { LIVE_PLATFORM } from '#tests/helpers/live-contracts.ts';
import { withGitHub } from '#tests/helpers/scripted-github.ts';
import { requestsOf } from '#tests/helpers/upload-case.ts';
import { answerJson, overServer, takeUpload, uploadServer } from '#tests/helpers/upload-server.ts';

layer(LIVE_PLATFORM)('GitHub release assets: deletion', (it) => {
  it.effect.each([
    {
      status: 204,
    },
    {
      status: 404,
    },
  ])('counts an asset as deleted where GitHub answers $status', ({ status }) => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onDelete: Function.constant(
          Effect.succeed(
            HttpServerResponse.empty({
              status,
            }),
          ),
        ),
        onUpload: takeUpload,
      });

      yield* withGitHub((gitHub) => {
        return gitHub.deleteAsset(700);
      }).pipe(overServer(server.origin));
      const requests = yield* requestsOf(server);

      assert.deepStrictEqual(requests, ['DELETE /repos/acme/widgets/releases/assets/700']);
    });
  });

  it.effect('fails a deletion the token may not make, naming the permission to grant', () => {
    return Effect.gen(function* () {
      const server = yield* uploadServer({
        onDelete: Function.constant(
          answerJson(403, {
            message: 'Resource not accessible by integration',
          }),
        ),
        onUpload: takeUpload,
      });

      const failure = yield* withGitHub((gitHub) => {
        return gitHub.deleteAsset(700);
      }).pipe(overServer(server.origin), Effect.flip);

      assert.strictEqual(failure.message, 'GitHub answered 403: Resource not accessible by integration, deleting release asset 700.');
      assert.include(failure.fix, '`contents: write`');
    });
  });
});
