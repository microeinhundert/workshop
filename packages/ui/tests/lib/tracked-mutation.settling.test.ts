// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { click, renderScoped } from '@studio/test-kit/component-views.ts';
import { Effect } from 'effect';
import { createElement } from 'remix/component';

import { DEFECTIVE, ECHO, guardedOnce, INTERRUPTED, MISSING, MutationProbe, output, shown, showsProgress, UNEXPECTED } from '#tests/helpers/mutation-probe.ts';

describe('Tracked mutation', () => {
  it.live('continues with the success of the mutation and leaves the component idle', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(
        createElement(MutationProbe, {
          mutation: ECHO,
        }),
      );

      yield* click(view, '#run', (current) => {
        return output(current, 'continued') !== 'none';
      });

      assert.deepStrictEqual(shown(view), {
        continued: 'saved draft',
        failure: 'none',
        guardedRuns: '0',
        progress: 'Idle',
      });
    });
  });

  it.live('shows the message of a failed mutation without continuing', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(
        createElement(MutationProbe, {
          mutation: MISSING,
        }),
      );

      yield* click(view, '#run', showsProgress('Failed'));

      assert.deepStrictEqual(shown(view), {
        continued: 'none',
        failure: 'The generation is gone.',
        guardedRuns: '0',
        progress: 'Failed',
      });
    });
  });

  it.live.each([
    {
      ending: 'hits a defect',
      mutation: DEFECTIVE,
    },
    {
      ending: 'is interrupted',
      mutation: INTERRUPTED,
    },
  ])('leaves the busy state with an unexpected failure when the mutation $ending', ({ mutation }) => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(
        createElement(MutationProbe, {
          mutation,
        }),
      );

      yield* click(view, '#run', showsProgress('Failed'));
      yield* click(view, '#guarded', guardedOnce);

      assert.deepStrictEqual(shown(view), {
        continued: 'none',
        failure: UNEXPECTED,
        guardedRuns: '1',
        progress: 'Failed',
      });
    });
  });
});
