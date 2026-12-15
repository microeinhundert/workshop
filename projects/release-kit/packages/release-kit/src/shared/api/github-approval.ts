import { Array, Effect, Function, Schema, String } from 'effect';
import { HttpClientRequest, HttpClientResponse } from 'effect/http';

import { decodeDeployment, decodeRelease, releaseOf } from '#src/shared/api/github-bodies.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { exchange, type GitHubCall, onSuccess, repositoryUrl, unreadable } from '#src/shared/api/github-rest.ts';
import { type Deployment, DeploymentPayloadSchema, type DeploymentRequest, type DeploymentStatus, DeploymentStatusSchema, type ReleasePublication, statusDescription, type WorkflowDispatch } from '#src/shared/model/github-records.ts';

/**
 * The body of `POST /deployments`: no merge of the default branch into the ref and no required checks, since the ref
 * is a release's tag, and an environment that stays.
 */
const CreateDeploymentBodySchema = Schema.Struct({
  auto_merge: Schema.Boolean,
  environment: Schema.String,
  payload: DeploymentPayloadSchema,
  ref: Schema.String,
  required_contexts: Schema.Array(Schema.String),
  transient_environment: Schema.Boolean,
});

/**
 * The body of `POST /deployments/{id}/statuses`.
 */
const CreateStatusBodySchema = Schema.Struct({
  auto_inactive: Schema.Boolean,
  description: Schema.String,
  state: DeploymentStatusSchema.fields.state,
});

/**
 * The body of `PATCH /releases/{id}` that publishes a draft.
 */
const PublishReleaseBodySchema = Schema.Struct({
  draft: Schema.Boolean,
  make_latest: Schema.Literals(['false', 'true']),
  prerelease: Schema.Boolean,
});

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
 * Sets the body of `POST /deployments`.
 */
const encodeCreateDeployment = HttpClientRequest.schemaBodyJson(CreateDeploymentBodySchema);

/**
 * Sets the body of `POST /deployments/{id}/statuses`.
 */
const encodeCreateStatus = HttpClientRequest.schemaBodyJson(CreateStatusBodySchema);

/**
 * Sets the body of `PATCH /releases/{id}` that publishes a draft.
 */
const encodePublishRelease = HttpClientRequest.schemaBodyJson(PublishReleaseBodySchema);

/**
 * Sets the body of `POST /actions/workflows/{workflow}/dispatches`.
 */
const encodeDispatch = HttpClientRequest.schemaBodyJson(DispatchBodySchema);

/**
 * Reads a workflow run.
 */
const decodeRun = HttpClientResponse.schemaBodyJson(RunBodySchema);

/**
 * Reads a success that has nothing to read, failing any other answer as a refusal.
 */
const sendWrite = (connection: GitHubConnection, call: GitHubCall) => {
  return exchange(connection, call, onSuccess(call, Function.constant(Effect.void)));
};

/**
 * Sends the creation of a Deployment and reads the Deployment GitHub made, with no status yet and the payload sent.
 */
const sendDeployment = (connection: GitHubConnection, deployment: DeploymentRequest, call: GitHubCall) => {
  return exchange(
    connection,
    call,
    onSuccess(call, (response) => {
      return Effect.mapBoth(decodeDeployment(response), {
        onFailure: unreadable(call.doing),
        onSuccess: (created): Deployment => {
          return {
            environment: created.environment,
            id: created.id,
            payload: deployment.payload,
            ref: created.ref,
            statuses: [],
          };
        },
      });
    }),
  );
};

/**
 * Creates a Deployment with no status yet, which GitHub neither merges into nor holds for checks.
 */
export const createDeployment = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.createDeployment')(function* (deployment: DeploymentRequest) {
    const repository = yield* repositoryUrl(connection);

    const request = yield* HttpClientRequest.post(`${repository}/deployments`).pipe(
      encodeCreateDeployment({
        auto_merge: false,
        environment: deployment.environment,
        payload: deployment.payload,
        ref: deployment.ref,
        required_contexts: [],
        transient_environment: false,
      }),
      Effect.orDie,
    );

    return yield* sendDeployment(connection, deployment, {
      doing: `creating the Deployment of ${deployment.ref} in ${deployment.environment}`,
      permission: 'deployments: write',
      request,
    });
  });
};

/**
 * Adds a status to a Deployment, with `auto_inactive`, so that a success retires the environment's earlier ones.
 */
export const deploymentStatusWriterOf = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.createDeploymentStatus')(function* (deployment: number, status: DeploymentStatus) {
    const repository = yield* repositoryUrl(connection);

    const request = yield* HttpClientRequest.post(`${repository}/deployments/${deployment}/statuses`).pipe(
      encodeCreateStatus({
        auto_inactive: true,
        description: statusDescription(status.description),
        state: status.state,
      }),
      Effect.orDie,
    );

    yield* sendWrite(connection, {
      doing: `setting Deployment ${deployment} to ${status.state}`,
      permission: 'deployments: write',
      request,
    });
  });
};

/**
 * Publishes a draft release, `make_latest` always explicit.
 */
export const publishRelease = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.publishRelease')(function* (release: number, publication: ReleasePublication) {
    const repository = yield* repositoryUrl(connection);

    const request = yield* HttpClientRequest.patch(`${repository}/releases/${release}`).pipe(
      encodePublishRelease({
        draft: false,
        make_latest: publication.makeLatest ? 'true' : 'false',
        prerelease: publication.prerelease,
      }),
      Effect.orDie,
    );

    const call: GitHubCall = {
      doing: `publishing GitHub Release ${release}`,
      permission: 'contents: write',
      request,
    };

    const published = yield* exchange(
      connection,
      call,
      onSuccess(call, (response) => {
        return Effect.mapError(decodeRelease(response), unreadable(call.doing));
      }),
    );

    return releaseOf(published);
  });
};

/**
 * Deletes a release; its tag stays.
 */
export const deleteRelease = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.deleteRelease')(function* (release: number) {
    const repository = yield* repositoryUrl(connection);

    yield* sendWrite(connection, {
      doing: `deleting GitHub Release ${release}`,
      permission: 'contents: write',
      request: HttpClientRequest.delete(`${repository}/releases/${release}`),
    });
  });
};

/**
 * The workflow file a run of the repository ran.
 */
export const runWorkflow = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.runWorkflow')(function* (run: string) {
    const repository = yield* repositoryUrl(connection);

    const call: GitHubCall = {
      doing: `reading workflow run ${run}`,
      permission: 'actions: read',
      request: HttpClientRequest.get(`${repository}/actions/runs/${run}`),
    };

    const read = yield* exchange(
      connection,
      call,
      onSuccess(call, (response) => {
        return Effect.mapError(decodeRun(response), unreadable(call.doing));
      }),
    );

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
