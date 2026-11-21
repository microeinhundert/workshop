// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { renderScoped } from '@studio/test-kit/component-views.ts';
import { Effect } from 'effect';
import { createElement, type Handle } from 'remix/component';

import { modal } from '#src/binding/modal.ts';

/**
 * Props of {@link DialogProbe}: whether the dialog is shown.
 */
interface DialogProbeProps {
  readonly open: boolean;
}

/**
 * A dialog shown as a modal while it is open.
 */
const DialogProbe = (handle: Handle<DialogProbeProps>) => {
  return () => {
    return createElement(
      'dialog',
      {
        mix: modal(handle.props.open),
      },
      'Dialog',
    );
  };
};

describe('Modal', () => {
  it.effect('shows the dialog as a modal while open and closes it otherwise', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(
        createElement(DialogProbe, {
          open: true,
        }),
      );

      const opened = view.$('dialog')?.hasAttribute('open');

      yield* Effect.promise(() => {
        return view.act(() => {
          view.root.render(
            createElement(DialogProbe, {
              open: false,
            }),
          );
        });
      });

      assert.isTrue(opened);
      assert.isFalse(view.$('dialog')?.hasAttribute('open'));
    });
  });
});
