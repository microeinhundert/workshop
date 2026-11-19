// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Effect, Exit } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';
import { createElement, type Handle } from 'remix/component';
import { render } from 'remix/component/test';
import { expect, onTestFinished } from 'vite-plus/test';

import { renderScoped } from '#tests/helpers/component-views.ts';
import { type ComponentProgram, mutate, onEvent, onSubmit, preventDefault } from '@/shared/ui/component-programs';
import { modal } from '@/shared/ui/modal';
import { pageRegistry } from '@/shared/ui/page-registry';

/**
 * Props of {@link ButtonProbe}: the program it runs.
 */
interface ButtonProbeProps {
  readonly program: ComponentProgram;
}

/**
 * Props of {@link FormProbe}: the program that receives the submitted data.
 */
interface FormProbeProps {
  readonly onData: (data: FormData) => ComponentProgram;
}

/**
 * Props of {@link DialogProbe}: whether the dialog is shown.
 */
interface DialogProbeProps {
  readonly open: boolean;
}

/**
 * A button that runs its program on every click.
 */
const ButtonProbe = (handle: Handle<ButtonProbeProps>) => {
  const click = onEvent(handle, 'click', () => {
    return handle.props.program;
  });

  return () => {
    return createElement('button', { mix: click, type: 'button' }, 'Run');
  };
};

/**
 * A field that cancels the browser's handling of every key press.
 */
const KeyProbe = (handle: Handle) => {
  const keydown = onEvent<HTMLInputElement, 'keydown'>(handle, 'keydown', preventDefault);

  return () => {
    return createElement('input', { mix: keydown });
  };
};

/**
 * A form with one field whose submissions run a program.
 */
const FormProbe = (handle: Handle<FormProbeProps>) => {
  const submit = onSubmit(handle, (data) => {
    return handle.props.onData(data);
  });

  return () => {
    return createElement('form', { mix: submit }, createElement('input', { name: 'key' }));
  };
};

/**
 * A dialog shown as a modal while it is open.
 */
const DialogProbe = (handle: Handle<DialogProbeProps>) => {
  return () => {
    return createElement('dialog', { mix: modal(handle.props.open) }, 'Dialog');
  };
};

/**
 * Dispatches a cancelable event on an element and tells whether a listener cancelled it.
 */
const cancelled = (element: HTMLElement | null, event: Event) => {
  return element?.dispatchEvent(event) === false;
};

/**
 * The key the form probe last submitted.
 */
const SUBMITTED_KEY = Atom.make<FormDataEntryValue | null>(null).pipe(Atom.keepAlive);

/**
 * Records the key a form submitted.
 */
const recordKey = (data: FormData) => {
  return Atom.set(SUBMITTED_KEY, data.get('key'));
};

/**
 * Increments a count.
 */
const increment = (count: number) => {
  return count + 1;
};

/**
 * Runs a program with a fresh atom registry.
 */
const withRegistry = <Success, Failure>(program: Effect.Effect<Success, Failure, AtomRegistry.AtomRegistry>) => {
  return Effect.suspend(() => {
    return program.pipe(Effect.provideService(AtomRegistry.AtomRegistry, AtomRegistry.make()));
  });
};

describe('Event programs', () => {
  it('runs the program on the page registry for every event', () => {
    const clicks = Atom.make(0).pipe(Atom.keepAlive);
    const view = render(createElement(ButtonProbe, { program: Atom.update(clicks, increment) }));
    onTestFinished(view.cleanup);
    view.$('button')?.click();
    view.$('button')?.click();
    expect(pageRegistry.get(clicks)).toBe(2);
  });

  it.live('interrupts a running program when its component is removed', () => {
    return Effect.gen(function* () {
      const interrupted = Atom.make(false).pipe(Atom.keepAlive);

      const program = Effect.onInterrupt(Effect.never, () => {
        return Atom.set(interrupted, true);
      });

      const view = render(createElement(ButtonProbe, { program }));
      view.$('button')?.click();
      view.cleanup();
      yield* Effect.yieldNow;
      expect(pageRegistry.get(interrupted)).toBe(true);
    });
  });

  it('cancels the browser handling of an event before the browser acts', () => {
    const view = render(createElement(KeyProbe, {}));
    onTestFinished(view.cleanup);
    expect(cancelled(view.$('input'), new KeyboardEvent('keydown', { cancelable: true, key: 'Escape' }))).toBe(true);
  });
});

describe('Form programs', () => {
  it('hands the entered data to the program instead of navigating, and clears the form', () => {
    const view = render(createElement(FormProbe, { onData: recordKey }));
    onTestFinished(view.cleanup);
    const field = view.container.querySelector<HTMLInputElement>('input');
    field?.setRangeText('secret-key');
    const navigationCancelled = cancelled(view.$('form'), new Event('submit', { cancelable: true }));
    expect([navigationCancelled, pageRegistry.get(SUBMITTED_KEY), field?.value]).toStrictEqual([true, 'secret-key', '']);
  });
});

describe('Mutation programs', () => {
  it.effect('succeeds with the result of the mutation', () => {
    return Effect.gen(function* () {
      const double = Atom.fn((value: number) => {
        return Effect.succeed(value * 2);
      });

      const result = yield* withRegistry(mutate(double, 21));
      expect(result).toBe(42);
    });
  });

  it.effect('fails with the failure of the mutation', () => {
    return Effect.gen(function* () {
      const reject = Atom.fn((reason: string) => {
        return Effect.fail(reason);
      });

      const exit = yield* Effect.exit(withRegistry(mutate(reject, 'refused')));
      expect(exit).toStrictEqual(Exit.fail('refused'));
    });
  });
});

describe('Modal dialogs', () => {
  it.effect('shows the dialog as a modal while open and closes it otherwise', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(createElement(DialogProbe, { open: true }));
      const opened = view.$('dialog')?.hasAttribute('open');

      yield* Effect.promise(() => {
        return view.act(() => {
          view.root.render(createElement(DialogProbe, { open: false }));
        });
      });

      expect([opened, view.$('dialog')?.hasAttribute('open')]).toStrictEqual([true, false]);
    });
  });
});
