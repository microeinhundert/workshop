import { Array, Effect, Option, pipe, Schema, Tuple } from 'effect';
import { HttpClientRequest } from 'effect/http';

import { decodeDeployment, decodeDeployments, decodePayload, decodeStatuses, type DeploymentBody } from '#src/shared/api/github-bodies.ts';
import { listing, readCall, sendRead, sendWrite, withParams } from '#src/shared/api/github-calls.ts';
import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { repositoryUrl } from '#src/shared/api/github-rest.ts';
import { type Deployment, DeploymentPayloadSchema, type DeploymentRequest, type DeploymentStatus, DeploymentStatusSchema, statusDescription } from '#src/shared/model/github-records.ts';

/**
 * How many Deployments' statuses are read at once.
 */
const STATUS_READS = 4;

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
 * Sets the body of `POST /deployments`.
 */
const encodeCreateDeployment = HttpClientRequest.schemaBodyJson(CreateDeploymentBodySchema);

/**
 * Sets the body of `POST /deployments/{id}/statuses`.
 */
const encodeCreateStatus = HttpClientRequest.schemaBodyJson(CreateStatusBodySchema);

/**
 * A Deployment with its statuses, newest first.
 */
const withStatuses = Effect.fnUntraced(function* (connection: GitHubConnection, repository: string, [deployment, payload]: readonly [DeploymentBody, Deployment['payload']]) {
  const call = readCall(`${repository}/deployments/${deployment.id}/statuses`, `reading the statuses of Deployment ${deployment.id}`, 'deployments: read');
  const statuses = yield* listing(connection, call, decodeStatuses);

  const read: Deployment = {
    environment: deployment.environment,
    id: deployment.id,
    payload,
    ref: deployment.ref,
    statuses: Array.map(statuses, (status): DeploymentStatus => {
      return {
        description: status.description ?? '',
        state: status.state,
      };
    }),
  };

  return read;
});

/**
 * The Deployments release-kit made, those whose payload names a target, a version, a run and a handle, each with its
 * payload.
 */
const releaseKitDeployments = (listed: readonly DeploymentBody[]) => {
  return Array.flatMap(listed, (deployment) => {
    return pipe(
      decodePayload(deployment.payload),
      Option.map((payload) => {
        return Tuple.make(deployment, payload);
      }),
      Option.toArray,
    );
  });
};

/**
 * The Deployments of an environment that release-kit made (those whose payload is release-kit's), each with
 * its statuses.
 */
export const deploymentsOf = (connection: GitHubConnection) => {
  return Effect.fn('GitHub.deployments')(function* (environment: string) {
    const repository = yield* repositoryUrl(connection);
    const call = readCall(`${repository}/deployments`, `listing the Deployments of ${environment}`, 'deployments: read');

    const listed = yield* listing(
      connection,
      withParams(call, {
        environment,
      }),
      decodeDeployments,
    );

    return yield* Effect.forEach(
      releaseKitDeployments(listed),
      (pair) => {
        return withStatuses(connection, repository, pair);
      },
      {
        concurrency: STATUS_READS,
      },
    );
  });
};

/**
 * A Deployment GitHub just made, with no status yet and the payload sent.
 */
const newDeployment = (made: Pick<DeploymentBody, 'environment' | 'id' | 'ref'>, payload: Deployment['payload']): Deployment => {
  return {
    environment: made.environment,
    id: made.id,
    payload,
    ref: made.ref,
    statuses: [],
  };
};

/**
 * Creates a Deployment, which GitHub neither merges into nor holds for checks, and answers with it as GitHub made it.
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

    const made = yield* sendRead(
      connection,
      {
        doing: `creating the Deployment of ${deployment.ref} in ${deployment.environment}`,
        permission: 'deployments: write',
        request,
      },
      decodeDeployment,
    );

    return newDeployment(made, deployment.payload);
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
