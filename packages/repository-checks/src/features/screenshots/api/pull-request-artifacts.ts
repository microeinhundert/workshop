import { Duration, Effect, Schema } from 'effect';

import { githubCall } from '#src/shared/api/github-call.ts';

/**
 * How long GitHub's command line may take to send one page.
 */
const DEADLINE = Duration.minutes(1);

/**
 * The version of GitHub's REST API that has the artifacts of a pull request.
 */
const API_VERSION = 'X-GitHub-Api-Version: 2026-03-10';

/**
 * A page as GitHub takes it. It names no commit: GitHub hides an artifact of a commit once the next one is pushed.
 */
const encodeArtifact = Schema.encodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      body: Schema.String,
      type: Schema.Literal('embedded_html'),
    }),
  ),
);

/**
 * A page for the "Artifacts" tab of a pull request, under a name of its own.
 */
interface ArtifactPage {
  readonly html: string;
  readonly name: string;
}

/**
 * Puts a page into the "Artifacts" tab of a pull request, in the place
 * of an earlier one of its name. Fails with `ToolFailed` where GitHub does not take it.
 */
export const publishArtifact = Effect.fn('publishArtifact')(function* (repository: string, pullRequest: number, { html, name }: ArtifactPage) {
  const input = yield* Effect.orDie(
    encodeArtifact({
      body: html,
      type: 'embedded_html',
    }),
  );

  yield* githubCall(
    {
      args: ['api', '--method', 'PUT', '--header', API_VERSION, `repos/${repository}/pulls/${pullRequest}/artifacts/${name}`, '--input', '-', '--silent'],
      input,
    },
    {
      deadline: DEADLINE,
      refusal: `GitHub did not take the artifact ${name}`,
    },
  );
});
