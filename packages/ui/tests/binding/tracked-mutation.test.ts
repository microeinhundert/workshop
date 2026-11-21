// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { click, type ComponentView, quiet, renderScoped } from '@studio/test-kit/component-views.ts';
import { Cause, Effect, Function, Option, Schema } from 'effect';
import { Atom } from 'effect/reactivity';
import { createElement, type Handle } from 'remix/component';

import { useState } from '#src/binding/component-atoms.ts';
import { onEvent } from '#src/binding/component-programs.ts';
import { progressFailure } from '#src/binding/mutation-progress.ts';
import { useTrackedMutation } from '#src/binding/tracked-mutation.ts';

/**
 * The failure a probe mutation ends with.
 */
class ProbeFailure extends Schema.TaggedError<
  ProbeFailure,
  {
    readonly brand: unique symbol;
  }
>()('ProbeFailure', {
  message: Schema.String,
}) {}

/**
 * A mutation of the probe: it answers its input, or fails with a Studio failure.
 */
type ProbeMutation = Atom.AtomResultFn<string, string, ProbeFailure>;

/**
 * Props of {@link MutationProbe}: the mutation its run button performs.
 */
interface MutationProbeProps {
  readonly mutation: ProbeMutation;
}

/**
 * The message the probe shows when its mutation ended without a Studio failure.
 */
const UNEXPECTED = 'Something unexpected went wrong.';

/**
 * The reason the probe shows for a mutation's cause: its failure's message, or {@link UNEXPECTED} for a defect or an
 * interruption.
 */
const describeFailure = (cause: Cause.Cause<ProbeFailure>) => {
  return Option.match(Cause.findErrorOption(cause), {
    onNone: Function.constant(UNEXPECTED),
    onSome: (failure) => {
      return failure.message;
    },
  });
};

/**
 * A mutation that echoes its input.
 */
const ECHO: ProbeMutation = Atom.fn((input: string) => {
  return Effect.succeed(`saved ${input}`);
});

/**
 * A mutation that fails with a Studio failure.
 */
const MISSING: ProbeMutation = Atom.fn(() => {
  return Effect.fail(
    ProbeFailure.make({
      message: 'The generation is gone.',
    }),
  );
});

/**
 * A mutation that hits a defect.
 */
const DEFECTIVE: ProbeMutation = Atom.fn(() => {
  return Effect.die('The mutation broke.');
});

/**
 * A mutation that is interrupted before it settles.
 */
const INTERRUPTED: ProbeMutation = Atom.fn(() => {
  return Effect.interrupt;
});

/**
 * A mutation that never settles.
 */
const PENDING: ProbeMutation = Atom.fn(() => {
  return Effect.never;
});

/**
 * Increments a count.
 */
const increment = (count: number) => {
  return count + 1;
};

/**
 * A component with one tracked mutation: buttons run it, run a guarded program, reject an attempt and clear its
 * failure, and outputs show its progress, the success its continuation received and how often the guarded program
 * ran.
 */
const MutationProbe = (handle: Handle<MutationProbeProps>) => {
  const tracked = useTrackedMutation(handle, describeFailure);
  const continued = useState(handle, 'none');
  const guardedRuns = useState(handle, 0);

  const run = onEvent(handle, 'click', () => {
    return tracked.run(handle.props.mutation, 'draft', (success) => {
      return Atom.set(continued.atom, success);
    });
  });

  const guarded = onEvent(handle, 'click', () => {
    return tracked.unlessBusy(Atom.update(guardedRuns.atom, increment));
  });

  const reject = onEvent(handle, 'click', () => {
    return tracked.reject('Refused on the page.');
  });

  const clear = onEvent(handle, 'click', () => {
    return tracked.clearFailure;
  });

  return () => {
    const progress = tracked.read();

    return createElement(
      'div',
      {},
      createElement(
        'button',
        {
          id: 'run',
          mix: run,
          type: 'button',
        },
        'Run',
      ),
      createElement(
        'button',
        {
          id: 'guarded',
          mix: guarded,
          type: 'button',
        },
        'Guarded',
      ),
      createElement(
        'button',
        {
          id: 'reject',
          mix: reject,
          type: 'button',
        },
        'Reject',
      ),
      createElement(
        'button',
        {
          id: 'clear',
          mix: clear,
          type: 'button',
        },
        'Clear',
      ),
      createElement(
        'output',
        {
          id: 'progress',
        },
        progress._tag,
      ),
      createElement(
        'output',
        {
          id: 'failure',
        },
        Option.getOrElse(progressFailure(progress), Function.constant('none')),
      ),
      createElement(
        'output',
        {
          id: 'continued',
        },
        continued.read(),
      ),
      createElement(
        'output',
        {
          id: 'guarded-runs',
        },
        String(guardedRuns.read()),
      ),
    );
  };
};

/**
 * Text of one of the probe's outputs.
 */
const output = (view: ComponentView, name: string) => {
  return view.$(`#${name}`)?.textContent;
};

/**
 * What the probe shows: its progress, the failure of the last attempt, the continued success and the guarded runs.
 */
const shown = (view: ComponentView) => {
  return {
    continued: output(view, 'continued'),
    failure: output(view, 'failure'),
    guardedRuns: output(view, 'guarded-runs'),
    progress: output(view, 'progress'),
  };
};

/**
 * Whether the probe shows the given progress.
 */
const showsProgress = (progress: string) => {
  return (view: ComponentView) => {
    return output(view, 'progress') === progress;
  };
};

/**
 * Whether the guarded program of the probe ran once.
 */
const guardedOnce = (view: ComponentView) => {
  return output(view, 'guarded-runs') === '1';
};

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
