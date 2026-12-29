import { WRITE_GRACE } from '@microeinhundert/effect-kit';
import { ghText } from '@microeinhundert/git';
import { Duration, Effect, Function, Schema, String } from 'effect';

/**
 * How long GitHub's command line may take for one page.
 */
const DEADLINE = Duration.minutes(1);

/**
 * The version of GitHub's REST API that has the artifacts of a pull request.
 */
const API_VERSION = 'X-GitHub-Api-Version: 2026-03-10';

/**
 * A page as GitHub takes it. It names no commit: GitHub hides an artifact of a commit once the next one is pushed.
 */
const encodePage = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      body: Schema.String,
      type: Schema.Literal('embedded_html'),
    }),
  ),
);

/**
 * Where a page is in the "Artifacts" tab of a pull request.
 */
export interface PullRequestArtifact {
  readonly name: string;
  readonly pullRequest: number;
  /**
   * `owner/name`, or `{owner}/{repo}` for the repository of the working copy, as `gh` finds it.
   */
  readonly repository: string;
}

/**
 * The arguments of a call that writes an artifact.
 */
const writeCall = (method: 'DELETE' | 'PUT', { name, pullRequest, repository }: PullRequestArtifact) => {
  return ['api', '--method', method, '--header', API_VERSION, `repos/${repository}/pulls/${pullRequest}/artifacts/${name}`, '--silent'];
};

/**
 * Puts a page into the "Artifacts" tab of a pull request, in the place of an earlier one of
 * its name and account. Fails with `ToolFailed` where GitHub does not take it.
 */
export const publishArtifact = Effect.fn('publishArtifact')(function* (artifact: PullRequestArtifact, html: string) {
  const input = yield* Effect.orDie(
    encodePage({
      body: html,
      type: 'embedded_html',
    }),
  );

  yield* ghText(
    {
      args: [...writeCall('PUT', artifact), '--input', '-'],
      input,
    },
    {
      deadline: DEADLINE,
      grace: WRITE_GRACE,
      refusal: `GitHub did not take the artifact ${artifact.name}`,
    },
  );
});

/**
 * Removes a page from the "Artifacts" tab of a pull request, and does nothing
 * where the account has none of its name. Fails with `ToolFailed` where GitHub does not remove it.
 */
export const removeArtifact = Effect.fn('removeArtifact')(function* (artifact: PullRequestArtifact) {
  yield* ghText(
    {
      args: writeCall('DELETE', artifact),
    },
    {
      deadline: DEADLINE,
      grace: WRITE_GRACE,
      refusal: `GitHub did not remove the artifact ${artifact.name}`,
    },
  ).pipe(
    Effect.catchIf(({ output }) => {
      return String.includes(output, 'HTTP 404');
    }, Function.constant(Effect.void)),
  );
});
