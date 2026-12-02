import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { GateOutcome, outcomeExitCode, outcomeOf, outcomeOfExit, outcomeText, signalNumber } from '#src/features/gate/model/gate-outcome.ts';

describe('Gate outcome', () => {
  it.each([
    {
      code: 0,
      outcome: GateOutcome.Exited({
        code: 0,
      }),
      text: 'exited 0',
    },
    {
      code: 3,
      outcome: GateOutcome.Exited({
        code: 3,
      }),
      text: 'exited 3',
    },
    {
      code: 137,
      outcome: GateOutcome.Died({
        signal: 9,
      }),
      text: 'died (signal 9)',
    },
    {
      code: 143,
      outcome: GateOutcome.Stopped({
        signal: 15,
      }),
      text: 'stopped (signal 15)',
    },
    {
      code: 124,
      outcome: GateOutcome.TimedOut({
        queued: false,
      }),
      text: 'timeout',
    },
    {
      code: 124,
      outcome: GateOutcome.TimedOut({
        queued: true,
      }),
      text: 'timeout (queued)',
    },
  ])('the record "$text" exits with $code and reads back as written', ({ code, outcome, text }) => {
    assert.strictEqual(outcomeText(outcome), text);
    assert.strictEqual(outcomeExitCode(outcome), code);
    assert.deepStrictEqual(outcomeOf(`${text}\n`), Option.some(outcome));
  });

  it('a record the kit did not write reads as none', () => {
    assert.isTrue(Option.isNone(outcomeOf('passed')));
    assert.isTrue(Option.isNone(outcomeOf('exited soon')));
  });

  it('a shell exit code above 128 is the signal that ended the command', () => {
    assert.deepStrictEqual(
      outcomeOfExit(130),
      GateOutcome.Died({
        signal: 2,
      }),
    );
    assert.deepStrictEqual(
      outcomeOfExit(128),
      GateOutcome.Exited({
        code: 128,
      }),
    );
  });

  it('a signal is numbered as on Linux and macOS, and one that differs counts as SIGKILL', () => {
    assert.strictEqual(signalNumber('SIGTERM'), 15);
    assert.strictEqual(signalNumber('SIGUSR1'), 9);
  });
});
