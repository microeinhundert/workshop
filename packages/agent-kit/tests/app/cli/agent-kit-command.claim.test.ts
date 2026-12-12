import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { AnswerRecord, failWithoutAnswer, LookupTable } from '@microeinhundert/effect-kit';
import { forkUntilSleeping, printedBy } from '@microeinhundert/test-kit';
import { Array, Effect, Exit, Fiber, Layer, Option, Schema, Struct } from 'effect';
import { Command } from 'effect/cli';
import { TestClock } from 'effect/testing';

import { agentKitCommand } from '#src/app/cli/agent-kit-command.ts';
import { SETTLE_DELAY } from '#src/features/claim/api/claim-task.ts';
import { StateSchema } from '#src/features/claim/model/claim-records.ts';
import { GitHubWriter } from '#src/shared/api/github-writer.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { GitHubFailed } from '#src/shared/model/gate-failures.ts';
import { failureTagOf } from '#tests/helpers/failure-tag.ts';
import { FakeRepository } from '#tests/helpers/fake-repository.ts';
import { issueJson } from '#tests/helpers/issue-records.ts';
import { atNoon } from '#tests/helpers/settled-claim.ts';

/**
 * The command line as the entry runs it, over whatever services the case provides, with an answer record of its own
 * per run: a run that ends as a success without a recorded answer fails with `NoVerdict`.
 */
const agentKit = (args: readonly string[]) => {
  return Command.runWith(agentKitCommand, {
    version: '0.0.0',
  })(args).pipe(failWithoutAnswer, Effect.provideServiceEffect(AnswerRecord, AnswerRecord.make));
};

/**
 * The arguments every command of an issue takes, for a run.
 */
const issueArgs = (run: string) => {
  return ['--issue', '7', '--repository', 'acme/widgets', '--run', run];
};

/**
 * Reads the JSON a command printed as a state.
 */
const decodeState = Schema.decodeUnknownEffect(Schema.fromJsonString(StateSchema));

/**
 * Runs the command line through the settle delay of a claim: the lines it printed on standard output and how it ended.
 */
const run = Effect.fnUntraced(function* (args: readonly string[]) {
  const fiber = yield* forkUntilSleeping(printedBy(agentKit(args).pipe(Effect.exit)), SETTLE_DELAY);

  yield* TestClock.adjust(SETTLE_DELAY);

  const printed = yield* Fiber.join(fiber);

  return {
    exit: printed.value,
    lines: printed.logLines,
  };
});

/**
 * What GitHub answers to the reads of the queue command: the owner and one open issue.
 */
const QUEUE_READS = LookupTable.make({
  'repos/acme/widgets': {
    owner: {
      login: 'owner',
    },
  },
  'repos/acme/widgets/issues?state=open&per_page=100&page=1': [
    issueJson({
      labels: ['ready-for-agent'],
      number: 3,
    }),
  ],
});

describe('The commands of the claim protocol', () => {
  layer(Layer.mergeAll(FakeRepository.layer, NodeServices.layer), {
    buildPerTest: true,
  })('of the claim protocol', (it) => {
    it.effect('claim answers the run and its expiry, and refuses another run, naming the holder', () => {
      return Effect.gen(function* () {
        yield* atNoon;

        const first = yield* run(['claim', ...issueArgs('run-a'), '--ttl-minutes', '30']);
        const second = yield* run(['claim', ...issueArgs('run-b')]);

        assert.deepStrictEqual(first.lines, ['claim: run run-a holds issue #7 until 2026-01-01T12:30:00.000Z']);
        assert.isTrue(Exit.isSuccess(first.exit));
        assert.deepStrictEqual(second.lines, ['claim: refused\n- Run run-a holds issue #7 until 2026-01-01T12:30:00.000Z.']);
        assert.deepStrictEqual(failureTagOf(second.exit), Option.some('GateRefused'));
      });
    });

    it.effect('release deletes the claims of the run and says how many', () => {
      return Effect.gen(function* () {
        yield* atNoon;
        yield* run(['claim', ...issueArgs('run-a')]);

        const released = yield* run(['release', ...issueArgs('run-a')]);
        const again = yield* run(['release', ...issueArgs('run-a')]);

        assert.deepStrictEqual(released.lines, ['release: 1 claims of run run-a on issue #7 deleted']);
        assert.deepStrictEqual(again.lines, ['release: 0 claims of run run-a on issue #7 deleted']);
        assert.isTrue(Exit.isSuccess(again.exit));
      });
    });

    it.effect('state prints the state it wrote as JSON, and refuses a run that does not hold the task', () => {
      return Effect.gen(function* () {
        yield* atNoon;

        const refused = yield* run(['state', ...issueArgs('run-a'), '--branch', 'x']);

        yield* run(['claim', ...issueArgs('run-a')]);

        const written = yield* run(['state', ...issueArgs('run-a'), '--branch', 'claude/x', '--pr', '12', '--last-step', 'one', '--next-step', 'two', '--brief', 'b']);
        const kept = yield* run(['state', ...issueArgs('run-a'), '--next-step', 'three']);
        const writtenState = yield* decodeState(String(written.lines[0]));
        const keptState = yield* decodeState(String(kept.lines[0]));

        assert.deepStrictEqual(failureTagOf(refused.exit), Option.some('GateRefused'));
        assert.strictEqual(refused.lines[0], 'state: refused\n- Run run-a does not hold issue #7: no claim is live.');
        assert.deepStrictEqual(Struct.omit(writtenState, ['updatedAt']), {
          branch: 'claude/x',
          brief: 'b',
          failures: [],
          lastStep: 'one',
          nextStep: 'two',
          pullRequest: 12,
          updatedBy: 'run-a',
        });
        assert.deepStrictEqual(Struct.pick(keptState, ['branch', 'nextStep']), {
          branch: 'claude/x',
          nextStep: 'three',
        });
      });
    });

    it.effect('fail says recorded for the first failure and parked for the second, and refuses a run that does not hold the task', () => {
      return Effect.gen(function* () {
        yield* atNoon;

        const refused = yield* run(['fail', ...issueArgs('run-a'), '--tried', 'x']);

        yield* run(['claim', ...issueArgs('run-a')]);

        const first = yield* run(['fail', ...issueArgs('run-a'), '--tried', 'one']);
        const second = yield* run(['fail', ...issueArgs('run-a'), '--tried', 'two']);

        assert.deepStrictEqual(failureTagOf(refused.exit), Option.some('GateRefused'));
        assert.deepStrictEqual([first.lines, second.lines], [['fail: recorded'], ['fail: parked']]);
        assert.isTrue(Exit.isSuccess(second.exit));
      });
    });

    it.effect('end in a usage error, not a refusal or a pass, for a time out of range, an empty run, a number that is not positive (an issue, a pull request) and a missing text', () => {
      return Effect.gen(function* () {
        const fakeRepository = yield* FakeRepository;

        const ended = yield* Effect.forEach(
          [
            ['claim', ...issueArgs('run-a'), '--ttl-minutes', '4'],
            ['claim', ...issueArgs('run-a'), '--ttl-minutes', '721'],
            ['claim', ...issueArgs('')],
            ['release', '--issue', '0', '--repository', 'acme/widgets', '--run', 'run-a'],
            ['state', ...issueArgs('run-a'), '--pr', '0'],
            ['fail', ...issueArgs('run-a')],
          ],
          run,
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(
          Array.map(ended, (result) => {
            return Exit.isFailure(result.exit) && !Option.contains(failureTagOf(result.exit), 'GateRefused');
          }),
          [true, true, true, true, true, true],
        );

        const writes = yield* fakeRepository.writes;

        assert.deepStrictEqual(writes, []);
      });
    });
  });

  layer(
    Layer.mergeAll(
      GitHub.layerFrom((path) => {
        return Option.match(QUEUE_READS.lookup(path), {
          onNone: () => {
            return GitHubFailed.make({
              message: `no answer for ${path}`,
            });
          },
          onSome: Effect.succeed,
        });
      }),
      GitHubWriter.layerFrom(() => {
        return GitHubFailed.make({
          message: 'the queue writes nothing',
        });
      }),
      NodeServices.layer,
    ),
    {
      buildPerTest: true,
    },
  )('queue', (it) => {
    it.effect('prints one JSON object', () => {
      return Effect.gen(function* () {
        const answered = yield* run(['queue', '--repository', 'acme/widgets']);

        assert.deepStrictEqual(answered.lines, ['{"inProgress":[],"ready":[{"byOwner":true,"labels":["ready-for-agent"],"number":3,"priority":false,"title":"Issue 3"}],"status":"open","untriaged":[],"waitingForOwner":[]}']);
        assert.isTrue(Exit.isSuccess(answered.exit));
      });
    });
  });

  layer(
    Layer.mergeAll(
      GitHub.layerFrom((path) => {
        return GitHubFailed.make({
          message: `down: ${path}`,
        });
      }),
      GitHubWriter.layerFrom(() => {
        return GitHubFailed.make({
          message: 'down',
        });
      }),
      NodeServices.layer,
    ),
    {
      buildPerTest: true,
    },
  )('queue, where GitHub cannot be read', (it) => {
    it.effect('ends with GitHubFailed and prints nothing', () => {
      return Effect.gen(function* () {
        const unreadable = yield* run(['queue', '--repository', 'acme/widgets']);

        assert.deepStrictEqual(failureTagOf(unreadable.exit), Option.some('GitHubFailed'));
        assert.deepStrictEqual(unreadable.lines, []);
      });
    });
  });
});
