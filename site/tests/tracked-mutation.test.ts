// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Effect, Function, Option } from 'effect';
import { Atom } from 'effect/reactivity';
import { createElement, type Handle } from 'remix/component';
import { render } from 'remix/component/test';
import { expect } from 'vite-plus/test';

import { NotFoundError } from '@/shared/model/errors';
import { onEvent } from '@/shared/ui/component-programs';
import { pageRegistry } from '@/shared/ui/page-registry';
import { useTrackedMutation } from '@/shared/ui/tracked-mutation';

/**
 * A mutation of the probe: it answers its input, or fails with a Studio failure.
 */
type ProbeMutation = Atom.AtomResultFn<string, string, NotFoundError>;

/**
 * Props of {@link MutationProbe}: the mutation its run button performs.
 */
interface MutationProbeProps {
  readonly mutation: ProbeMutation;
}

/**
 * The success the probe's continuation last received.
 */
const CONTINUED = Atom.make(Option.none<string>()).pipe(Atom.keepAlive);

/**
 * How often the probe's guarded program ran.
 */
const GUARDED_RUNS = Atom.make(0).pipe(Atom.keepAlive);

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
  return Effect.fail(NotFoundError.make({ message: 'The generation is gone.' }));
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
 * failure, and outputs
 * show its progress.
 */
const MutationProbe = (handle: Handle<MutationProbeProps>) => {
  const tracked = useTrackedMutation(handle);

  const run = onEvent(handle, 'click', () => {
    return tracked.run(handle.props.mutation, 'draft', (success) => {
      return Atom.set(CONTINUED, Option.some(success));
    });
  });

  const guarded = onEvent(handle, 'click', () => {
    return tracked.unlessBusy(Atom.update(GUARDED_RUNS, increment));
  });

  const reject = onEvent(handle, 'click', () => {
    return tracked.reject('Refused on the page.');
  });

  const clear = onEvent(handle, 'click', () => {
    return tracked.clearFailure;
  });

  return () => {
    const { busy, failure } = tracked.read();

    return createElement(
      'div',
      {},
      createElement('button', { id: 'run', mix: run, type: 'button' }, 'Run'),
      createElement('button', { id: 'guarded', mix: guarded, type: 'button' }, 'Guarded'),
      createElement('button', { id: 'reject', mix: reject, type: 'button' }, 'Reject'),
      createElement('button', { id: 'clear', mix: clear, type: 'button' }, 'Clear'),
      createElement('output', { id: 'busy' }, String(busy)),
      createElement('output', { id: 'failure' }, Option.getOrElse(failure, Function.constant('none'))),
    );
  };
};

/**
 * Renders the probe for a mutation and clicks its buttons in order, letting each click settle.
 */
const clickThrough = Effect.fnUntraced(function* (mutation: ProbeMutation, buttons: readonly string[]) {
  pageRegistry.set(CONTINUED, Option.none());
  pageRegistry.set(GUARDED_RUNS, 0);
  const view = render(createElement(MutationProbe, { mutation }));

  yield* Effect.forEach(
    buttons,
    (button) => {
      return Effect.andThen(
        Effect.promise(() => {
          return view.act(() => {
            view.$(`#${button}`)?.click();
          });
        }),
        Effect.sleep('10 millis'),
      );
    },
    { concurrency: 1, discard: true },
  );

  return view;
});

/**
 * Text of the probe's progress outputs.
 */
const progressOf = (view: ReturnType<typeof render>) => {
  return { busy: view.$('#busy')?.textContent, failure: view.$('#failure')?.textContent };
};

describe('Tracked mutations', () => {
  it.live('continues with the success of the mutation and leaves the component idle', () => {
    return Effect.gen(function* () {
      const view = yield* clickThrough(ECHO, ['run']);
      expect([progressOf(view), pageRegistry.get(CONTINUED)]).toStrictEqual([{ busy: 'false', failure: 'none' }, Option.some('saved draft')]);
      view.cleanup();
    });
  });

  it.live('shows the message of a failed mutation without continuing', () => {
    return Effect.gen(function* () {
      const view = yield* clickThrough(MISSING, ['run']);
      expect([progressOf(view), pageRegistry.get(CONTINUED)]).toStrictEqual([{ busy: 'false', failure: 'The generation is gone.' }, Option.none()]);
      view.cleanup();
    });
  });

  it.live('is busy while the mutation is in flight and skips guarded programs', () => {
    return Effect.gen(function* () {
      const view = yield* clickThrough(PENDING, ['run', 'guarded']);
      expect([progressOf(view), pageRegistry.get(GUARDED_RUNS)]).toStrictEqual([{ busy: 'true', failure: 'none' }, 0]);
      view.cleanup();
    });
  });

  it.live('runs guarded programs while idle', () => {
    return Effect.gen(function* () {
      const view = yield* clickThrough(ECHO, ['guarded']);
      expect(pageRegistry.get(GUARDED_RUNS)).toBe(1);
      view.cleanup();
    });
  });

  it.live('records a refused attempt as a failure and clears it when the next run starts', () => {
    return Effect.gen(function* () {
      const refused = yield* clickThrough(PENDING, ['reject']);
      const shownAfterRefusal = progressOf(refused);
      yield* Effect.promise(() => {
        return refused.act(() => {
          refused.$('#run')?.click();
        });
      });
      expect([shownAfterRefusal, progressOf(refused)]).toStrictEqual([
        { busy: 'false', failure: 'Refused on the page.' },
        { busy: 'true', failure: 'none' },
      ]);
      refused.cleanup();
    });
  });

  it.live('forgets the last failure on request', () => {
    return Effect.gen(function* () {
      const view = yield* clickThrough(MISSING, ['run', 'clear']);
      expect(progressOf(view)).toStrictEqual({ busy: 'false', failure: 'none' });
      view.cleanup();
    });
  });
});
