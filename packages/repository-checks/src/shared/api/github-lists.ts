import { PROCESS_GRACE, ToolFailed, unfinishedReport } from '@microeinhundert/effect-kit';
import { ghRun } from '@microeinhundert/git';
import { Array, Duration, Effect, Schema, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

/**
 * How long GitHub's command line may take for one list, every page of it.
 */
const DEADLINE = Duration.minutes(1);

/**
 * A list of GitHub's REST API: its path below the repository, and the `jq` filter that
 * gives what is read of each entry. `jq` reads a field GitHub no longer sends as `null`,
 * which would make a list short without a word, so each filter goes through `entriesWith`.
 */
interface RestList {
  readonly filter: string;
  readonly path: string;
}

/**
 * The start of a filter: the entries of a list, failing on one without the fields.
 */
export const entriesWith = (...fields: readonly string[]) => {
  const checks = Array.map(fields, (field) => {
    return `has("${field}")`;
  });

  return `.[] | if ${Array.join(checks, ' and ')} then . else error("GitHub left out one of ${Array.join(fields, ', ')}") end`;
};

/**
 * What GitHub's command line prints of every page of a list: one entry a line. Fails
 * with `ToolFailed` where it does not run to its end or answers with an error.
 */
const printedList = Effect.fnUntraced(function* (repository: string, { filter, path }: RestList) {
  const { exitCode, stderr, stdout } = yield* ghRun(
    {
      args: ['api', '--paginate', `repos/${repository}/${path}`, '--jq', filter],
    },
    {
      deadline: DEADLINE,
      grace: PROCESS_GRACE,
    },
  ).pipe(
    Effect.mapError(({ reason }) => {
      return ToolFailed.make(unfinishedReport('gh', reason));
    }),
  );

  if (exitCode !== ChildProcessSpawner.ExitCode(0)) {
    return yield* ToolFailed.make({
      message: `GitHub could not be read: gh failed with exit code ${exitCode}.`,
      output: stderr,
    });
  }

  return Array.filter(String.split(stdout, '\n'), String.isNonEmpty);
});

/**
 * Reads every entry of a list as the schema has it. Fails with `ToolFailed`
 * where GitHub cannot be read, or prints what the schema does not take.
 */
export const listOf = <Entry extends Schema.Decoder<unknown>>(entry: Entry) => {
  const decode = Schema.decodeEffect(Schema.Array(Schema.fromJsonString(entry)));

  return Effect.fnUntraced(function* (repository: string, list: RestList) {
    const lines = yield* printedList(repository, list);

    return yield* decode(lines).pipe(
      Effect.mapError(({ message }) => {
        return ToolFailed.make({
          message: `GitHub answered ${list.path} in a form this command does not read.`,
          output: message,
        });
      }),
    );
  });
};
