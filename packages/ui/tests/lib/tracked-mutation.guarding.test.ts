// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { click, quiet, renderScoped } from '@studio/test-kit/component-views.ts';
import { Effect } from 'effect';
import { createElement } from 'remix/component';

import { ECHO, guardedOnce, MutationProbe, output, PENDING, shown, showsProgress } from '#tests/helpers/mutation-probe.ts';

describe('Tracked mutation', () => {
  it.live('is busy while the mutation is in flight and skips guarded programs', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(
        createElement(MutationProbe, {
          mutation: PENDING,
        }),
      );

      yield* click(view, '#run', showsProgress('Busy'));
      yield* click(view, '#guarded', showsProgress('Busy'));
      yield* quiet(() => {
        return output(view, 'guarded-runs') !== '0';
      });

      assert.deepStrictEqual(shown(view), {
        continued: 'none',
        failure: 'none',
        guardedRuns: '0',
        progress: 'Busy',
      });
    });
  });

  it.live('runs guarded programs while idle', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(
        createElement(MutationProbe, {
          mutation: ECHO,
        }),
      );

      yield* click(view, '#guarded', guardedOnce);

      assert.strictEqual(output(view, 'guarded-runs'), '1');
    });
  });
});
