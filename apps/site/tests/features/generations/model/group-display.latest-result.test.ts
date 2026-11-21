import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Cause } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { latestGroupResult } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { counts, group } from '#tests/helpers/group-states.ts';

/**
 * A group's state.
 */
type GroupState = typeof GroupStateSchema.Type;

describe('Latest group result', () => {
  it('prefers live progress once it has produced a state', () => {
    const live = group({
      counts: counts({
        active: 3,
        ready: 1,
      }),
    });

    const result = latestGroupResult(AsyncResult.success(group()), AsyncResult.success(live));

    assertSome(AsyncResult.value(result), live);
  });

  it('falls back to the saved state before live progress produces one', () => {
    const saved = group();

    const result = latestGroupResult(AsyncResult.success(saved), AsyncResult.initial());

    assertSome(AsyncResult.value(result), saved);
  });

  it('reports a failed update while keeping the latest known state', () => {
    const saved = group();

    const result = latestGroupResult(AsyncResult.success(saved), AsyncResult.fail('offline'));

    assertSome(AsyncResult.error(result), 'offline');
    assertSome(AsyncResult.value(result), saved);
  });

  it('reports the live failure before the saved failure', () => {
    const result = latestGroupResult(AsyncResult.fail('saved offline'), AsyncResult.fail('live offline'));

    assertSome(AsyncResult.error(result), 'live offline');
  });

  it.each([
    {
      case: 'a defect in the live progress',
      progress: AsyncResult.failure<GroupState, string>(Cause.die('broken stream')),
      saved: AsyncResult.success<GroupState, string>(group()),
    },
    {
      case: 'an interrupted live progress',
      progress: AsyncResult.failure<GroupState, string>(Cause.interrupt()),
      saved: AsyncResult.success<GroupState, string>(group()),
    },
    {
      case: 'a defect in the saved state',
      progress: AsyncResult.initial<GroupState, string>(),
      saved: AsyncResult.failure<GroupState, string>(Cause.die('broken query')),
    },
    {
      case: 'an interrupted saved state',
      progress: AsyncResult.initial<GroupState, string>(),
      saved: AsyncResult.failure<GroupState, string>(Cause.interrupt()),
    },
  ])('reports $case as a failure', ({ progress, saved }) => {
    const result = latestGroupResult(saved, progress);

    assert.isTrue(AsyncResult.isFailure(result));
  });

  it('keeps the saved state when the live progress fails without a typed error', () => {
    const saved = group();

    const result = latestGroupResult(AsyncResult.success(saved), AsyncResult.failure(Cause.die('broken stream')));

    assertSome(AsyncResult.value(result), saved);
  });

  it('knows nothing before either the saved state or live progress arrives', () => {
    const result = latestGroupResult(AsyncResult.initial(), AsyncResult.initial());

    assert.isTrue(AsyncResult.isInitial(result));
  });
});
