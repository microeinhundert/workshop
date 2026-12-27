import { Array, Effect, Schema, String } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { readCall, sendRead, sendWrite } from '#src/shared/api/github-calls.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { repositoryUrl } from '#src/shared/api/github-rest.ts';
import type { WorkflowDispatch } from '#src/shared/model/github-records.ts';

/**
 * The body of `POST /actions/workflows/{workflow}/dispatches`.
 */
const DispatchBodySchema = Schema.Struct({
  ref: Schema.String,
});

/**
 * A workflow run as the REST API answers it, of which release-kit reads the workflow file.
 */
const RunBodySchema = Schema.Struct({
  path: Schema.NonEmptyString,
});

/**
 * Sets the body of `POST /actions/workflows/{workflow}/dispatches`.
 */
const encodeDispatch = HttpClientRequest.schemaBodyJson(DispatchBodySchema);

/**
 * Reads a workflow run.
 */
const decodeRun = HttpClientResponse.schemaBodyJson(RunBodySchema);

/**
 * The workflow file a run of the repository ran.
 */
export const runWorkflow = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.runWorkflow')(function* (run: string) {
    const repository = yield* repositoryUrl(connection);
    const read = yield* sendRead(connection, readCall(`${repository}/actions/runs/${run}`, `reading workflow run ${run}`, 'actions: read'), decodeRun);

    return read.path;
  });
};

/**
 * The file name of a workflow, which the dispatch address takes, from its path in the repository.
 */
const workflowFile = (workflow: string) => {
  return Array.lastNonEmpty(String.split(workflow, '/'));
};

/**
 * Starts a manual run of a workflow on a ref.
 */
export const dispatchWorkflow = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.dispatchWorkflow')(function* (dispatch: WorkflowDispatch) {
    const repository = yield* repositoryUrl(connection);
    const file = workflowFile(dispatch.workflow);

    const request = yield* HttpClientRequest.post(`${repository}/actions/workflows/${file}/dispatches`).pipe(
      encodeDispatch({
        ref: dispatch.ref,
      }),
      Effect.orDie,
    );

    yield* sendWrite(connection, {
      doing: `starting a run of ${file} on ${dispatch.ref}`,
      permission: 'actions: write',
      request,
    });
  });
};
