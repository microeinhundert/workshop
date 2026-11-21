// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { Effect } from 'effect';
import { Atom } from 'effect/reactivity';
import { createElement, type Handle } from 'remix/component';
import { render } from 'remix/component/test';

import { type ComponentProgram, onEvent, onSubmit, preventDefault } from '#src/binding/component-programs.ts';
import { pageRegistry } from '#src/binding/page-registry.ts';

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
 * A button that runs its program on every click.
 */
const ButtonProbe = (handle: Handle<ButtonProbeProps>) => {
  const click = onEvent(handle, 'click', () => {
    return handle.props.program;
  });

  return () => {
    return createElement(
      'button',
      {
        mix: click,
        type: 'button',
      },
      'Run',
    );
  };
};

/**
 * A field that cancels the browser's handling of every key press.
 */
const KeyProbe = (handle: Handle) => {
  const keydown = onEvent<HTMLInputElement, 'keydown'>(handle, 'keydown', preventDefault);

  return () => {
    return createElement('input', {
      mix: keydown,
    });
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
    return createElement(
      'form',
      {
        mix: submit,
      },
      createElement('input', {
        name: 'key',
      }),
    );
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

describe('Component programs', () => {
  it('runs the program on the page registry for every event', () => {
    const clicks = Atom.make(0).pipe(Atom.keepAlive);

    const view = render(
      createElement(ButtonProbe, {
        program: Atom.update(clicks, increment),
      }),
    );

    onTestFinished(view.cleanup);

    view.$('button')?.click();
    view.$('button')?.click();

    assert.strictEqual(pageRegistry.get(clicks), 2);
  });

  it.effect('interrupts a running program when its component is removed', () => {
    return Effect.gen(function* () {
      const interrupted = Atom.make(false).pipe(Atom.keepAlive);

      const program = Effect.onInterrupt(Effect.never, () => {
        return Atom.set(interrupted, true);
      });

      const view = render(
        createElement(ButtonProbe, {
          program,
        }),
      );

      view.$('button')?.click();
      view.cleanup();
      yield* Effect.yieldNow;

      assert.isTrue(pageRegistry.get(interrupted));
    });
  });

  it('cancels the browser handling of an event before the browser acts', () => {
    const view = render(createElement(KeyProbe, {}));
    onTestFinished(view.cleanup);

    const keyCancelled = cancelled(
      view.$('input'),
      new KeyboardEvent('keydown', {
        cancelable: true,
        key: 'Escape',
      }),
    );

    assert.isTrue(keyCancelled);
  });

  it('hands the entered data of a form to the program instead of navigating, and clears the form', () => {
    const view = render(
      createElement(FormProbe, {
        onData: recordKey,
      }),
    );

    onTestFinished(view.cleanup);
    const field = view.container.querySelector<HTMLInputElement>('input');
    field?.setRangeText('secret-key');

    const navigationCancelled = cancelled(
      view.$('form'),
      new Event('submit', {
        cancelable: true,
      }),
    );

    assert.isTrue(navigationCancelled);
    assert.strictEqual(pageRegistry.get(SUBMITTED_KEY), 'secret-key');
    assert.strictEqual(field?.value, '');
  });
});
