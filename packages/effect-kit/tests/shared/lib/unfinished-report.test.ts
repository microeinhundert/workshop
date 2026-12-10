import { assert, describe, it } from '@effect/vitest';
import { Duration } from 'effect';

import { ProcessLost, ProcessNotStarted, ProcessSignalled, ProcessTimedOut } from '#src/shared/lib/process-failures.ts';
import { unfinishedReport } from '#src/shared/lib/unfinished-report.ts';

describe('Unfinished process report', () => {
  it('words a process that could not start with the reason, and prints nothing', () => {
    const report = unfinishedReport(
      'git',
      ProcessNotStarted.make({
        message: 'spawn git ENOENT',
      }),
    );

    assert.deepStrictEqual(report, {
      message: 'Could not run git: spawn git ENOENT',
      output: '',
    });
  });

  it('words a lost process with the reason', () => {
    const report = unfinishedReport(
      'npm',
      ProcessLost.make({
        message: 'the pipe broke',
      }),
    );

    assert.deepStrictEqual(report, {
      message: 'npm was lost before it finished: the pipe broke',
      output: '',
    });
  });

  it('words a signalled process with its signal and gives what it printed, standard output first', () => {
    const report = unfinishedReport(
      'gh',
      ProcessSignalled.make({
        message: 'ended',
        signal: 'SIGKILL',
        stderr: 'err',
        stdout: 'out',
      }),
    );

    assert.deepStrictEqual(report, {
      message: 'gh was stopped by SIGKILL before it finished',
      output: 'outerr',
    });
  });

  it('words a timed-out process with its deadline', () => {
    const report = unfinishedReport(
      'ps',
      ProcessTimedOut.make({
        after: Duration.minutes(1),
        message: 'late',
      }),
    );

    assert.deepStrictEqual(report, {
      message: `ps had not finished after ${Duration.format(Duration.minutes(1))} and was stopped`,
      output: '',
    });
  });
});
