import { assert, describe, it } from '@effect/vitest';
import { DateTime, Option } from 'effect';

import { type GateFacts, mergeGateReasons } from '#src/features/merge-gate/lib/merge-gate-reasons.ts';
import type { CheckRun } from '#src/shared/model/github-records.ts';

/**
 * A moment of the cases, from its text.
 */
const at = (text: string) => {
  return Option.getOrThrow(DateTime.make(text));
};

/**
 * The names the gate requires in these cases.
 */
const REQUIRED = ['Tasks', 'Check'];

/**
 * A check run, completed and started at the start of 2026 unless the case says otherwise.
 */
const run = (
  name: string,
  conclusion: null | string,
  options: {
    readonly startedAt?: string;
    readonly status?: string;
  } = {},
): CheckRun => {
  return {
    conclusion,
    name,
    started_at: at(options.startedAt ?? '2026-01-01T00:00:00Z'),
    status: options.status ?? 'completed',
  };
};

/**
 * An open pull request whose required checks succeeded.
 */
const GREEN: GateFacts = {
  draft: false,
  required: REQUIRED,
  runs: [run('Tasks', 'success'), run('Check', 'success')],
  state: 'open',
};

describe('the merge gate', () => {
  it('passes an open pull request whose every check succeeded', () => {
    assert.deepStrictEqual(mergeGateReasons(GREEN), []);
  });

  it('accepts skipped and neutral runs, required or not', () => {
    const runs = [run('Tasks', 'skipped'), run('Check', 'neutral'), run('Extra', 'skipped')];

    assert.deepStrictEqual(
      mergeGateReasons({
        ...GREEN,
        runs,
      }),
      [],
    );
  });

  it('refuses a closed pull request and a draft, each by name', () => {
    const reasons = mergeGateReasons({
      ...GREEN,
      draft: true,
      state: 'closed',
    });

    assert.lengthOf(reasons, 2);
    assert.include(reasons[0], 'closed');
    assert.include(reasons[1], 'draft');
  });

  it('refuses a required check that has not run', () => {
    const reasons = mergeGateReasons({
      ...GREEN,
      runs: [run('Tasks', 'success')],
    });

    assert.deepStrictEqual(reasons, ['Required check "Check" has not run on the head commit.']);
  });

  it('refuses a queued or running check, naming its state', () => {
    const runs = [
      run('Tasks', null, {
        status: 'queued',
      }),
      run('Check', null, {
        status: 'in_progress',
      }),
    ];

    assert.deepStrictEqual(
      mergeGateReasons({
        ...GREEN,
        runs,
      }),
      ['Check "Check" is in_progress, not completed.', 'Check "Tasks" is queued, not completed.'],
    );
  });

  it('refuses a failed, cancelled and timed out run', () => {
    const runs = [run('Tasks', 'failure'), run('Check', 'cancelled'), run('Extra', 'timed_out')];

    assert.deepStrictEqual(
      mergeGateReasons({
        ...GREEN,
        runs,
      }),
      ['Check "Check" ended with cancelled.', 'Check "Extra" ended with timed_out.', 'Check "Tasks" ended with failure.'],
    );
  });

  it('refuses a completed run without a conclusion', () => {
    const runs = [run('Tasks', null), run('Check', 'success')];

    assert.deepStrictEqual(
      mergeGateReasons({
        ...GREEN,
        runs,
      }),
      ['Check "Tasks" ended with no conclusion.'],
    );
  });

  it('judges only the most recently started run of a name, the later of equal starts being the one listed last', () => {
    const rerun = [
      run('Tasks', 'failure'),
      run('Tasks', 'success', {
        startedAt: '2026-01-01T01:00:00Z',
      }),
      run('Check', 'success'),
      run('Check', 'failure', {
        startedAt: '2025-12-31T00:00:00Z',
      }),
    ];

    const regression = [
      run('Tasks', 'success'),
      run('Tasks', 'failure', {
        startedAt: '2026-01-01T01:00:00Z',
      }),
      run('Check', 'success'),
    ];

    assert.deepStrictEqual(
      mergeGateReasons({
        ...GREEN,
        runs: rerun,
      }),
      [],
    );
    assert.deepStrictEqual(
      mergeGateReasons({
        ...GREEN,
        runs: regression,
      }),
      ['Check "Tasks" ended with failure.'],
    );
  });

  it('counts a run that has not started as the newest of its name', () => {
    const runs = [run('Tasks', 'success'), { conclusion: null, name: 'Tasks', started_at: null, status: 'queued' }, run('Check', 'success')];

    assert.deepStrictEqual(
      mergeGateReasons({
        ...GREEN,
        runs,
      }),
      ['Check "Tasks" is queued, not completed.'],
    );
  });

  it('refuses an unrequired failing check too', () => {
    assert.deepStrictEqual(
      mergeGateReasons({
        ...GREEN,
        runs: [...GREEN.runs, run('Extra', 'failure')],
      }),
      ['Check "Extra" ended with failure.'],
    );
  });
});
