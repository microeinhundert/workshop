import { runProcess } from '@studio/effect-kit';
import { Context, Duration, Effect, FileSystem, Layer, Path, pipe, Predicate, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long GitHub's CLI gets to answer for one issue.
 */
export const GH_DEADLINE = Duration.seconds(30);

/**
 * How long GitHub's CLI gets to stop once its call is interrupted before it is killed.
 */
const GH_SHUTDOWN_GRACE = Duration.seconds(2);

/**
 * The `owner/name` of a GitHub repository in the URL of a manifest's `repository` field.
 */
const GITHUB_REPOSITORY = /github\.com[/:](?<repository>[^/]+\/[^/]+?)(?:\.git)?$/u;

/**
 * The state of an issue on GitHub.
 */
export const IssueStateSchema = Schema.Literals(['closed', 'open']);

/**
 * The state of an issue: open or closed.
 */
export type IssueState = typeof IssueStateSchema.Type;

/**
 * Reads the state GitHub's CLI printed.
 */
const decodeIssueState = Schema.decodeUnknownEffect(IssueStateSchema);

/**
 * The part of this package's manifest that names the repository its issues live in.
 */
const decodeManifestRepository = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      repository: Schema.Struct({
        url: Schema.String,
      }),
    }),
  ),
);

/**
 * The state of an issue could not be read: GitHub's CLI is missing, not signed in, offline, or answered something else.
 * `cause` holds what failed; the failure never leaves the process that checks the matrix.
 */
export class IssueStateUnreadable extends Schema.TaggedError<
  IssueStateUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('IssueStateUnreadable', {
  cause: Schema.Defect(),
  message: Schema.String,
}) {}

/**
 * The failure for an issue whose state could not be read, with the reason and what failed.
 */
const unreadable = (issue: number, reason: string, cause: unknown) => {
  return IssueStateUnreadable.make({
    cause,
    message: `The state of issue #${issue} could not be read through gh: ${reason}`,
  });
};

/**
 * The `owner/name` of the repository the package's `package.json` names in its `repository` field, where the issues of
 * its spec live.
 */
const manifestRepository = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', 'package.json'));
  const manifest = yield* decodeManifestRepository(text);
  const repository = GITHUB_REPOSITORY.exec(manifest.repository.url)?.groups?.repository;

  if (Predicate.isUndefined(repository)) {
    return yield* Effect.die(`The repository field of package.json names no GitHub repository: ${manifest.repository.url}`);
  }

  return repository;
});

/**
 * Reads the state of an issue of the given repository through `gh api`, which authenticates with `GH_TOKEN` or the
 * user's own login.
 */
const readIssueState = Effect.fn('readIssueState')(
  function* (repository: string, issue: number) {
    const run = yield* runProcess(
      ChildProcess.make('gh', ['api', `repos/${repository}/issues/${issue}`, '--jq', '.state'], {
        forceKillAfter: GH_SHUTDOWN_GRACE,
        stdin: 'ignore',
      }),
    );

    if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
      const reason = String.trim(run.stderr);

      return yield* unreadable(issue, reason, new Error(`gh exited with ${run.exitCode}: ${reason}`));
    }

    return yield* decodeIssueState(pipe(run.stdout, String.trim));
  },
  Effect.timeout(GH_DEADLINE),
  (effect, _repository, issue) => {
    return Effect.catchTags(effect, {
      PlatformError: (cause) => {
        return Effect.fail(unreadable(issue, cause.message, cause));
      },
      ProcessSignalled: (cause) => {
        return Effect.fail(unreadable(issue, cause.message, cause));
      },
      SchemaError: (cause) => {
        return Effect.fail(unreadable(issue, cause.message, cause));
      },
      TimeoutError: (cause) => {
        return Effect.fail(unreadable(issue, `no answer within ${Duration.format(GH_DEADLINE)}`, cause));
      },
    });
  },
);

/**
 * The issue states of the repository the package's manifest names, read through GitHub's CLI on the process spawner the
 * layer is built with.
 */
const make = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const repository = yield* manifestRepository;

  return {
    stateOf: (issue: number) => {
      return Effect.provideService(readIssueState(repository, issue), ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
    },
  };
});

/**
 * The states of the issues the coverage matrix is planned on. The unit suite gives a fixed source (`IssueStates.of`),
 * so it needs no network; `npm run coverage:matrix` reads GitHub through `IssueStates.layerNoDeps`.
 */
export class IssueStates extends Context.Service<IssueStates>()('@studio/harness-kit/tooling/coverage-matrix/issue-states/IssueStates', {
  make,
}) {
  /**
   * The issue states GitHub reports, for the repository of the package's manifest.
   */
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
