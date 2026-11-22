import { Array, Duration, Effect, Option, Ref, Stream } from 'effect';
import { HttpServer, HttpServerRequest, HttpServerResponse } from 'effect/http';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { type R2DeletionPage, R2DeletionPageSchema } from '#src/app/r2-copy/model/r2-record-deletion.ts';

/**
 * A dry-run page containing one draft and one job record.
 */
export const MATCHED_RECORDS: R2DeletionPage = {
  counts: {
    credentials: 0,
    drafts: 1,
    jobs: 1,
    previewDimensions: 0,
  },
  isDeleted: false,
  keys: ['users/owner/drafts/draft', 'users/owner/jobs/draft/job'],
};

/**
 * An empty bucket after the approved records were deleted.
 */
export const EMPTY_RECORDS: R2DeletionPage = {
  counts: {
    credentials: 0,
    drafts: 0,
    jobs: 0,
    previewDimensions: 0,
  },
  isDeleted: false,
  keys: [],
};

/**
 * Encodes a response through the operator endpoint's page schema.
 */
const pageResponse = HttpServerResponse.schemaJson(R2DeletionPageSchema);

/**
 * Records every request and answers the corresponding fixture page.
 */
const operatorResponse = (requests: Ref.Ref<readonly string[]>, pages: readonly R2DeletionPage[]) => {
  return Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const previous = yield* Ref.get(requests);
    yield* Ref.update(requests, (urls) => {
      return [...urls, request.url];
    });

    const page = Option.getOrElse(Array.get(pages, previous.length), () => {
      return EMPTY_RECORDS;
    });

    return yield* pageResponse(page);
  });
};

/**
 * Runs the real CLI against the local test server with fixture-only credentials, collecting its output and exit.
 */
export const runStudioDb = Effect.fn('runStudioDb')(function* (args: readonly string[], pages: readonly R2DeletionPage[] = [MATCHED_RECORDS]) {
  const server = yield* HttpServer.HttpServer;
  const requests = yield* Ref.make<readonly string[]>([]);
  yield* server.serve(operatorResponse(requests, pages));
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const handle = yield* spawner.spawn(
    ChildProcess.make('node', ['scripts/studio-db.ts', 'delete-r2-records', ...args], {
      env: {
        MIGRATION_TOKEN: 'test-migration-token',
        STUDIO_LOCAL_URL: HttpServer.formatAddress(server.address),
      },
      extendEnv: true,
      forceKillAfter: Duration.seconds(2),
    }),
  );

  const output = yield* Stream.mkString(Stream.decodeText(handle.all));
  const exitCode = yield* handle.exitCode;

  return {
    exitCode,
    output,
    requests: yield* Ref.get(requests),
  };
});
