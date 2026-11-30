import { runProcess } from '@studio/effect-kit';
import { Context, Duration, Effect, Layer, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * The repository the issues of spec #643 live in.
 */
const SPEC_REPOSITORY = 'microeinhundert/flux-person-compose-studio';

/**
 * How long GitHub's CLI gets to answer for one issue.
 */
const GH_DEADLINE = Duration.seconds(30);

/**
 * How long GitHub's CLI gets to stop once its call is interrupted before it is killed.
 */
const GH_SHUTDOWN_GRACE = Duration.seconds(2);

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
 * The state of an issue could not be read: GitHub's CLI is missing, not signed in, offline, or answered something else.
 */
export class IssueStateUnreadable extends Schema.TaggedError<
  IssueStateUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('IssueStateUnreadable', {
  message: Schema.String,
}) {}

/**
 * Where the coverage check reads whether an issue of spec #643 is still open.
 */
export interface IssueStateSource {
  readonly stateOf: (issue: number) => Effect.Effect<IssueState, IssueStateUnreadable>;
}

/**
 * The states of the issues the coverage matrix is planned on. The unit suite gives a fixed source, so it needs no
 * network; `npm run coverage:matrix` reads GitHub through `githubIssueStates`.
 */
export class IssueStates extends Context.Service<IssueStates, IssueStateSource>()('@studio/harness-kit/tooling/coverage-matrix/issue-states/IssueStates') {}

/**
 * The failure for an issue whose state could not be read, with the reason.
 */
const unreadable = (issue: number, reason: string) => {
  return IssueStateUnreadable.make({
    message: `The state of issue #${issue} could not be read through gh: ${reason}`,
  });
};

/**
 * Reads the state of an issue of the spec's repository through `gh api`, which authenticates with `GH_TOKEN` or the
 * user's own login.
 */
const readIssueState = Effect.fn('readIssueState')(
  function* (issue: number) {
    const run = yield* runProcess(
      ChildProcess.make('gh', ['api', `repos/${SPEC_REPOSITORY}/issues/${issue}`, '--jq', '.state'], {
        forceKillAfter: GH_SHUTDOWN_GRACE,
        stdin: 'ignore',
      }),
    );

    if (run.exitCode !== ChildProcessSpawner.ExitCode(0)) {
      return yield* unreadable(issue, String.trim(run.stderr));
    }

    return yield* decodeIssueState(String.trim(run.stdout));
  },
  Effect.timeout(GH_DEADLINE),
  (effect, issue) => {
    return Effect.catchTags(effect, {
      PlatformError: (cause) => {
        return Effect.fail(unreadable(issue, cause.message));
      },
      ProcessSignalled: (cause) => {
        return Effect.fail(unreadable(issue, cause.message));
      },
      SchemaError: (cause) => {
        return Effect.fail(unreadable(issue, cause.message));
      },
      TimeoutError: () => {
        return Effect.fail(unreadable(issue, `no answer within ${Duration.format(GH_DEADLINE)}`));
      },
    });
  },
);

/**
 * The states of the spec's issues as GitHub reports them, on the process spawner the layer is built with.
 */
export const githubIssueStates = Layer.effect(
  IssueStates,
  Effect.gen(function* () {
    const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    return IssueStates.of({
      stateOf: (issue) => {
        return Effect.provideService(readIssueState(issue), ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner);
      },
    });
  }),
);
