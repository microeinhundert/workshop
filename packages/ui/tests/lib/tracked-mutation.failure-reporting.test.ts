// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { click, renderScoped } from '@studio/test-kit/component-views.ts';
import { Effect } from 'effect';
import { createElement } from 'remix/component';

import { MISSING, MutationProbe, PENDING, shown, showsProgress } from '#tests/helpers/mutation-probe.ts';

describe('Tracked mutation', () => {
  it.live('records a refused attempt as a failure and clears it when the next run starts', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(
        createElement(MutationProbe, {
          mutation: PENDING,
        }),
      );

      yield* click(view, '#reject', showsProgress('Failed'));
      const shownAfterRefusal = shown(view);
      yield* click(view, '#run', showsProgress('Busy'));

      assert.deepStrictEqual(shownAfterRefusal, {
        continued: 'none',
        failure: 'Refused on the page.',
        guardedRuns: '0',
        progress: 'Failed',
      });
      assert.deepStrictEqual(shown(view), {
        continued: 'none',
        failure: 'none',
        guardedRuns: '0',
        progress: 'Busy',
      });
    });
  });

  it.live('forgets the last failure on request', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(
        createElement(MutationProbe, {
          mutation: MISSING,
        }),
      );

      yield* click(view, '#run', showsProgress('Failed'));
      yield* click(view, '#clear', showsProgress('Idle'));

      assert.deepStrictEqual(shown(view), {
        continued: 'none',
        failure: 'none',
        guardedRuns: '0',
        progress: 'Idle',
      });
    });
  });
});
