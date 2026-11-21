import { Context, Duration, Effect, Exit, Layer, Path, Schema } from 'effect';
import { UrlParams } from 'effect/http';
import { ChildProcess, type ChildProcessSpawner } from 'effect/process';

import { ToolFailed } from '#src/tools/tool-failed.ts';
import { requireSuccess, runTool, TOOL_SHUTDOWN_GRACE } from '#src/tools/tool-run.ts';

/**
 * Where GitHub takes the files that issue and pull request bodies and comments show, as GitHub's CLI uploads them
 * for `--attach` (`internal/attachments` of cli/cli). The answer names the file's URL, which a comment plays as a
 * video when it stands alone in its own paragraph.
 */
const UPLOAD_ENDPOINT = 'https://uploads.github.com/user-attachments/assets';

/**
 * What GitHub reports about the checkout's repository, as far as an upload needs it.
 */
const RepositorySchema = Schema.fromJsonString(Schema.Struct({ id: Schema.Finite }));

/**
 * What the upload endpoint answers: the uploaded file's URL.
 */
const UploadAnswerSchema = Schema.fromJsonString(Schema.Struct({ url: Schema.String.check(Schema.isPattern(/^https:\/\//u, { message: 'Expected an HTTPS URL' })) }));

/**
 * Reads the description of the repository GitHub's CLI printed.
 */
const decodeRepository = Schema.decodeEffect(RepositorySchema);

/**
 * Reads the upload endpoint's answer.
 */
const decodeUploadAnswer = Schema.decodeEffect(UploadAnswerSchema);

/**
 * Runs GitHub's CLI against GitHub's API and returns what it printed.
 */
const ghApi = Effect.fnUntraced(function* (args: readonly string[]) {
  const run = yield* Effect.flatMap(runTool('gh api', ChildProcess.make('gh', ['api', ...args], { forceKillAfter: TOOL_SHUTDOWN_GRACE })), requireSuccess);

  return run.stdout;
});

/**
 * The numeric id of the checkout's repository, which the upload endpoint files every upload under.
 */
const repositoryId = Effect.gen(function* () {
  const output = yield* ghApi(['repos/{owner}/{repo}']);

  const repository = yield* Effect.mapError(decodeRepository(output), (cause) => {
    return ToolFailed.make({ message: 'gh returned an unreadable description of the repository.', output: cause.message });
  });

  return repository.id;
});

/**
 * Uploads one MP4 recording under the repository and returns its URL.
 */
const uploadFile = Effect.fnUntraced(function* (repository: number, file: string) {
  const path = yield* Path.Path;

  const query = UrlParams.fromInput([
    ['name', path.basename(file)],
    ['content_type', 'video/mp4'],
    ['repository_id', `${repository}`],
  ]);

  const endpoint = `${UPLOAD_ENDPOINT}?${UrlParams.toString(query)}`;

  const output = yield* Effect.mapError(ghApi(['--method', 'POST', endpoint, '--header', 'Content-Type: application/octet-stream', '--header', 'Accept: application/vnd.github+json', '--input', file]), (failure) => {
    return ToolFailed.make({ message: `Could not upload ${file}.`, output: `${failure.message}\n${failure.output}` });
  });

  const answer = yield* Effect.mapError(decodeUploadAnswer(output), (cause) => {
    return ToolFailed.make({ message: `GitHub named no URL for the upload of ${file}.`, output: `${cause.message}\n${output}` });
  });

  return answer.url;
});

/**
 * Uploads through GitHub's CLI, which authenticates with `GH_TOKEN` or the user's own login and resolves the
 * repository from the checkout. The token needs write access to the repository's contents and pull requests; the
 * workflow's own token is refused (issue #10). The repository's id is looked up at the first upload and kept; a failed
 * lookup is not kept, so the next upload tries again.
 */
const make = Effect.gen(function* () {
  const platform = yield* Effect.context<ChildProcessSpawner.ChildProcessSpawner | Path.Path>();

  const cachedRepositoryId = yield* Effect.cachedWithTTL(Effect.provideContext(repositoryId, platform), (exit) => {
    if (Exit.isFailure(exit)) {
      return Duration.zero;
    }

    return Duration.infinity;
  });

  return {
    upload: (file: string) => {
      const repository = Effect.mapError(cachedRepositoryId, (failure) => {
        return ToolFailed.make({ message: `Could not upload ${file}: ${failure.message}`, output: failure.output });
      });

      return Effect.flatMap(repository, (id) => {
        return Effect.provideContext(uploadFile(id, file), platform);
      });
    },
  };
});

/**
 * Uploads a recording to GitHub so a pull request comment can play it inline, and returns its URL.
 */
export class VideoUploads extends Context.Service<VideoUploads>()('@studio/browser-tests/report/video-uploads/VideoUploads', { make }) {
  /**
   * Uploads through GitHub's CLI.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
