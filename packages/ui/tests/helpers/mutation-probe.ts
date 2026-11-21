import type { ComponentView } from '@studio/test-kit/component-views.ts';
import { Array, Cause, Effect, Function, Option, Schema, String } from 'effect';
import { Atom } from 'effect/reactivity';
import { createElement, type Handle } from 'remix/component';

import { useState } from '#src/binding/component-atoms.ts';
import { type ComponentProgram, onEvent } from '#src/binding/component-programs.ts';
import { progressFailure } from '#src/binding/mutation-progress.ts';
import { type TrackedMutation, useTrackedMutation } from '#src/binding/tracked-mutation.ts';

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
export const UNEXPECTED = 'Something unexpected went wrong.';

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
export const ECHO: ProbeMutation = Atom.fn((input: string) => {
  return Effect.succeed(`saved ${input}`);
});

/**
 * A mutation that fails with a Studio failure.
 */
export const MISSING: ProbeMutation = Atom.fn(() => {
  return Effect.fail(
    ProbeFailure.make({
      message: 'The generation is gone.',
    }),
  );
});

/**
 * A mutation that hits a defect.
 */
export const DEFECTIVE: ProbeMutation = Atom.fn(() => {
  return Effect.die('The mutation broke.');
});

/**
 * A mutation that is interrupted before it settles.
 */
export const INTERRUPTED: ProbeMutation = Atom.fn(() => {
  return Effect.interrupt;
});

/**
 * A mutation that never settles.
 */
export const PENDING: ProbeMutation = Atom.fn(() => {
  return Effect.never;
});

/**
 * Increments a count.
 */
const increment = (count: number) => {
  return count + 1;
};

/**
 * Creates a probe button whose clicks run the program, and returns its render function; the button's label is its
 * id, capitalized.
 */
const probeButton = (handle: Handle<MutationProbeProps>, id: string, program: () => ComponentProgram) => {
  const mix = onEvent(handle, 'click', program);

  return () => {
    return createElement(
      'button',
      {
        id,
        mix,
        type: 'button',
      },
      String.capitalize(id),
    );
  };
};

/**
 * One output of the probe, with the given id and text.
 */
const probeOutput = (id: string, text: string) => {
  return createElement(
    'output',
    {
      id,
    },
    text,
  );
};

/**
 * The state atoms the probe's buttons change: the success its continuation received and how often the guarded
 * program ran.
 */
interface ProbeAtoms {
  readonly continued: Atom.Writable<string>;
  readonly guardedRuns: Atom.Writable<number>;
}

/**
 * Creates the probe's buttons, which run the tracked mutation, run a guarded program, reject an attempt and clear its
 * failure, and returns their render functions.
 */
const probeButtons = (handle: Handle<MutationProbeProps>, tracked: TrackedMutation<ProbeFailure>, { continued, guardedRuns }: ProbeAtoms) => {
  return [
    probeButton(handle, 'run', () => {
      return tracked.run(handle.props.mutation, 'draft', (success) => {
        return Atom.set(continued, success);
      });
    }),
    probeButton(handle, 'guarded', () => {
      return tracked.unlessBusy(Atom.update(guardedRuns, increment));
    }),
    probeButton(handle, 'reject', () => {
      return tracked.reject('Refused on the page.');
    }),
    probeButton(handle, 'clear', Function.constant(tracked.clearFailure)),
  ];
};

/**
 * A component with one tracked mutation: buttons run it, run a guarded program, reject an attempt and clear its
 * failure, and outputs show its progress, the success its continuation received and how often the guarded program
 * ran.
 */
export const MutationProbe = (handle: Handle<MutationProbeProps>) => {
  const tracked = useTrackedMutation(handle, describeFailure);
  const continued = useState(handle, 'none');
  const guardedRuns = useState(handle, 0);

  const buttons = probeButtons(handle, tracked, {
    continued: continued.atom,
    guardedRuns: guardedRuns.atom,
  });

  return () => {
    const progress = tracked.read();

    return createElement(
      'div',
      {},
      ...Array.map(buttons, (button) => {
        return button();
      }),
      probeOutput('progress', progress._tag),
      probeOutput('failure', Option.getOrElse(progressFailure(progress), Function.constant('none'))),
      probeOutput('continued', continued.read()),
      probeOutput('guarded-runs', `${guardedRuns.read()}`),
    );
  };
};

/**
 * Text of one of the probe's outputs.
 */
export const output = (view: ComponentView, name: string) => {
  return view.$(`#${name}`)?.textContent;
};

/**
 * What the probe shows: its progress, the failure of the last attempt, the continued success and the guarded runs.
 */
export const shown = (view: ComponentView) => {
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
export const showsProgress = (progress: string) => {
  return (view: ComponentView) => {
    return output(view, 'progress') === progress;
  };
};

/**
 * Whether the guarded program of the probe ran once.
 */
export const guardedOnce = (view: ComponentView) => {
  return output(view, 'guarded-runs') === '1';
};
