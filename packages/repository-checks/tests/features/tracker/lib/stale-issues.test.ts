import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { failing, HANGING, printedBy, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, Option, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { printStaleIssues } from '#src/features/tracker/lib/stale-issues.ts';

/**
 * What each program answers, by a part of its command line that no other has.
 */
interface Answers {
  readonly blockers: ProcessAnswer;
  readonly issues: ProcessAnswer;
  readonly pulls: ProcessAnswer;
  readonly remote: ProcessAnswer;
}

/**
 * What `gh` prints of a list: one entry a line.
 */
const listing = (...entries: readonly string[]) => {
  return printing(`${Array.join(entries, '\n')}\n`);
};

/**
 * An issue as the filter prints it, which is neither finished nor left behind.
 */
const SOUND = '{"blockers":{"all":0,"open":0},"body":"","changedAt":"2026-12-27T12:00:00Z","isReopened":false,"number":8,"title":"Issue 8"}';

/**
 * A tracker of three issues: one a merged pull request was to close, one that waits for a dropped one, and one that is
 * neither.
 */
const TRACKER: Answers = {
  blockers: listing('{"body":"","isDropped":true,"isOpen":false,"number":4}'),
  issues: listing(
    '{"blockers":{"all":1,"open":0},"body":"","changedAt":"2026-12-27T12:00:00Z","isReopened":false,"number":9,"title":"Issue 9"}',
    SOUND,
    '{"blockers":{"all":0,"open":0},"body":"","changedAt":"2026-12-27T12:00:00Z","isReopened":false,"number":7,"title":"Issue 7"}',
  ),
  pulls: listing('{"body":"Closes #6, #7","mergedAt":"2026-12-27T13:00:00Z","number":20}'),
  remote: printing('git@github.com:owner/name.git\n'),
};

/**
 * What the program of a command line answers.
 */
const answerOf = ({ blockers, issues, pulls, remote }: Answers) => {
  return (line: string) => {
    if (String.startsWith(line, 'git ')) {
      return remote;
    }

    if (String.includes(line, 'blocked_by?')) {
      return blockers;
    }

    if (String.includes(line, 'issues?state=open')) {
      return issues;
    }

    return pulls;
  };
};

/**
 * Runs the command on a tracker that answers so: gives what it printed, how it failed where it did, and the command
 * lines it ran.
 */
const runOn = Effect.fnUntraced(function* (answers: Partial<Answers>) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const spawner = scriptedSpawner(
    started,
    answerOf({
      ...TRACKER,
      ...answers,
    }),
  );

  const { logText, value } = yield* printStaleIssues('.').pipe(Effect.flip, Effect.option, Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), printedBy);
  const processes = yield* Ref.get(started);

  return {
    lines: Array.map(processes, ({ line }) => {
      return line;
    }),
    logText,
    refusal: Option.map(value, ({ message, output }) => {
      return `${message}\n${output}`;
    }),
  };
});

/**
 * How the command fails on a tracker that answers so; it prints no list then, which would read as an empty one.
 */
const refusalOn = Effect.fnUntraced(function* (answers: Partial<Answers>) {
  const { logText, refusal } = yield* runOn(answers);

  assert.strictEqual(logText, '');

  return yield* Effect.fromOption(refusal);
});

layer(NodeServices.layer)('printStaleIssues', (it) => {
  it.effect('prints each stale issue once by its number, with its reasons, and how many there are', () => {
    return Effect.gen(function* () {
      const { logText, refusal } = yield* runOn({});

      assert.deepStrictEqual(refusal, Option.none());
      assert.strictEqual(
        logText,
        unindent`
          #7 Issue 7
            - pull request #20 has merged to close this, and it is still open
          #9 Issue 9
            - it waits for work that will not come: closed as not planned, #4

          2 of the 3 open issues look finished or left behind. Read each before you close or correct it.
        `,
      );
    });
  });

  it.effect('reads two lists of the repository `origin` names and the blockers of an issue that has a closed one', () => {
    return Effect.gen(function* () {
      const { lines } = yield* runOn({});

      const reads = Array.map(Array.drop(lines, 1), (line) => {
        return Array.headNonEmpty(String.split(line, ' --jq '));
      });

      assert.sameMembers(reads, ['gh api --paginate repos/owner/name/issues?state=open&per_page=100', 'gh api --paginate repos/owner/name/pulls?state=all&per_page=100', 'gh api --paginate repos/owner/name/issues/9/dependencies/blocked_by?per_page=100']);
    });
  });

  it.effect('says that no issue is stale where none is', () => {
    return Effect.gen(function* () {
      const { logText } = yield* runOn({
        issues: listing(SOUND),
      });

      assert.strictEqual(logText, 'None of the 1 open issues looks finished or left behind.');
    });
  });

  it.effect('fails with what `gh` said where one of the lists cannot be read, and prints no list', () => {
    return Effect.gen(function* () {
      const offline = failing('error connecting to api.github.com');

      const ofIssues = yield* refusalOn({
        issues: offline,
      });

      const ofPulls = yield* refusalOn({
        pulls: offline,
      });

      const ofBlockers = yield* refusalOn({
        blockers: offline,
      });

      const expected = 'GitHub could not be read, so nothing is known of its issues: gh failed with exit code 1.\nerror connecting to api.github.com';

      assert.deepStrictEqual([ofIssues, ofPulls, ofBlockers], [expected, expected, expected]);
    });
  });

  it.effect('fails where `gh` is not installed', () => {
    return Effect.gen(function* () {
      const refusal = yield* refusalOn({
        issues: UNSTARTABLE,
      });

      assert.include(refusal, 'Could not run gh');
    });
  });

  it.effect('fails where GitHub leaves out a field it is judged by', () => {
    return Effect.gen(function* () {
      const refusal = yield* refusalOn({
        issues: listing('{"number":7}'),
      });

      assert.include(refusal, 'GitHub answered issues?state=open&per_page=100 in a form this command does not read');
      assert.include(refusal, 'blockers');
    });
  });

  it.effect('fails where `origin` is missing or names no repository', () => {
    return Effect.gen(function* () {
      const local = yield* refusalOn({
        remote: printing('name'),
      });

      const broken = yield* refusalOn({
        remote: UNSTARTABLE,
      });

      assert.include(local, 'The remote `origin` names no repository on GitHub');
      assert.include(broken, 'The remote `origin` could not be read');
    });
  });

  it.effect('ends a `gh` that hangs', () => {
    return Effect.gen(function* () {
      const run = yield* Effect.forkChild(
        refusalOn({
          pulls: HANGING,
        }),
      );

      yield* TestClock.adjust(Duration.minutes(2));

      const refusal = yield* Fiber.join(run);

      assert.include(refusal, 'gh had not finished after 1m and was stopped');
    });
  });
});
