import { git } from '@microeinhundert/git/testing';
import { type FileTree, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Path, pipe, Schema, String, Struct } from 'effect';

import { type ExampleEnvironment, type ExampleRun, runExample } from '#tests/helpers/example-command.ts';
import { exampleRepository, manifest } from '#tests/helpers/example-repository.ts';
import type { PlatformAnswers, RecordedWrite } from '#tests/helpers/stand-in-github.ts';
import { type NpmAnswers, standInPlatforms } from '#tests/helpers/stand-in-platforms.ts';

/**
 * The commit the pages show for the one a version was released from.
 */
const RELEASED_COMMIT = '3f9c2ab41d7e60b85a92c4f3e1d8076b5a4c9e21';

/**
 * The commit the pages show for a later one.
 */
const LATER_COMMIT = '9b1e0aa7c5d2843f6e0b19a8d7c4f5e2361b80cd';

/**
 * How many characters of a commit release-kit prints where it shortens it.
 */
const SHORT = 7;

/**
 * What a job of the release workflow on `main` has in its environment.
 */
const JOB = {
  GITHUB_ACTIONS: 'true',
  GITHUB_EVENT_NAME: 'push',
  GITHUB_REF_NAME: 'main',
  GITHUB_RUN_ID: '4242',
} as const satisfies ExampleEnvironment;

/**
 * The world an example's commands run in: the files it adds to its repository, and what the platforms answer it.
 */
export interface ExampleWorld {
  /**
   * What GitHub and the npm registry answer, which can name the commit the repository is on.
   */
  readonly answers?: (commit: string) => PlatformAnswers;
  readonly files: FileTree;
  /**
   * What the `npm` command answers.
   */
  readonly npm?: NpmAnswers;
}

/**
 * A run of a job, with the summary GitHub shows for it.
 */
export interface JobRun extends ExampleRun {
  readonly summary: string;
}

/**
 * `@acme/widgets` at a version, with its changelog, as the release pull request leaves them.
 */
export const widgetsAt = (version: string): FileTree => {
  return {
    'packages/widgets/CHANGELOG.md': `# @acme/widgets\n\n## ${version}\n\n### Minor Changes\n\n- Widgets come in two sizes.\n`,
    'packages/widgets/package.json': manifest('@acme/widgets', version),
  };
};

/**
 * A text with a commit, whole and shortened, replaced by the one the pages show.
 */
const showCommit = (commit: string, shown: string) => {
  return (text: string) => {
    return pipe(text, String.replaceAll(commit, shown), String.replaceAll(pipe(commit, String.takeLeft(SHORT)), pipe(shown, String.takeLeft(SHORT))));
  };
};

/**
 * Decodes the release pull request release-kit opens.
 */
const decodePullRequest = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      body: Schema.String,
      title: Schema.String,
    }),
  ),
);

/**
 * What shows a text of the repository as the pages do, with the same
 * commits every time: the one it started on, and the one it is on now.
 */
const showingCommits = Effect.fnUntraced(function* (root: string, commit: string) {
  const head = yield* git(root, ['rev-parse', 'HEAD']);

  return (text: string) => {
    return pipe(text, showCommit(commit, RELEASED_COMMIT), showCommit(head, LATER_COMMIT));
  };
});

/**
 * Runs `release-kit` as a job of the release workflow does, and gives the summary beside what it prints.
 */
const runJob = Effect.fnUntraced(function* (root: string, args: readonly string[], environment: ExampleEnvironment) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    output: '',
    summary: '',
  });

  const summaryFile = path.join(folder, 'summary');

  const files = {
    GITHUB_OUTPUT: path.join(folder, 'output'),
    GITHUB_STEP_SUMMARY: summaryFile,
  };

  const ran = yield* runExample(root, args, {
    ...JOB,
    ...files,
    ...environment,
  });

  const summary = yield* fileSystem.readFileString(summaryFile);

  const answered: JobRun = {
    ...ran,
    summary,
  };

  return answered;
});

/**
 * The pull request a run opened, as the pages show it.
 */
const openedPullRequest = Effect.fnUntraced(function* (root: string, commit: string, recorded: Effect.Effect<readonly RecordedWrite[]>) {
  const writes = yield* recorded;

  const opening = Array.findFirst(writes, ({ request }) => {
    return request === 'POST /pulls';
  });

  const { body } = yield* Effect.fromOption(opening);
  const opened = yield* decodePullRequest(body);
  const show = yield* showingCommits(root, commit);

  return Struct.evolve(opened, {
    body: show,
  });
});

/**
 * The repository `acme/widgets` with the given files, beside stand-ins for GitHub and npm: its folder, what runs
 * `release-kit` in it, by hand and as a job of the release workflow, and the pull request those runs opened.
 */
export const exampleWorld = Effect.fnUntraced(function* ({ answers = Function.constant({}), files, npm = {} }: ExampleWorld) {
  const root = yield* exampleRepository(files);
  const commit = yield* git(root, ['rev-parse', 'HEAD']);
  const platforms = yield* standInPlatforms(answers(commit), npm);

  return {
    job: Effect.fnUntraced(function* (args: readonly string[], environment: ExampleEnvironment = {}) {
      const ran = yield* runJob(root, args, Struct.assign(platforms.environment, environment));
      const show = yield* showingCommits(root, commit);

      return Struct.evolve(ran, {
        printed: show,
        summary: show,
      });
    }),
    pullRequest: openedPullRequest(root, commit, platforms.writes),
    root,
    run: Effect.fnUntraced(function* (args: readonly string[], environment: ExampleEnvironment = {}) {
      const ran = yield* runExample(root, args, Struct.assign(platforms.environment, environment));
      const show = yield* showingCommits(root, commit);

      return Struct.evolve(ran, {
        printed: show,
      });
    }),
  };
});
