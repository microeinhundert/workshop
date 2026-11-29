// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html, HtmlServer } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { placedServerMarkup } from '@studio/test-kit/features/views/lib/server-markup.ts';
import { BUSY, failedFor, IDLE, MutationProgressSchema } from '@studio/ui/shared/model/mutation-progress.ts';
import { Effect, Schema } from 'effect';

import { ADDITION_COPY, AdditionDraftSchema, NEW_ADDITION } from '#src/features/generations/model/group-addition.ts';
import { GroupAdditionDialog, type GroupAdditionDialogProps } from '#src/features/generations/ui/group-addition-dialog/group-addition-dialog.ts';

/**
 * What the owner of the dialog hears: a close, a confirm, a typed count and a step.
 */
const OwnerMessage = UiSchema.TaggedEnum({
  ClickedConfirm: {},
  EnteredCount: {
    entry: Schema.String,
  },
  RequestedCloseDialog: {},
  SteppedCount: {
    step: Schema.Literals([-1, 1]),
  },
});

/**
 * What the owner draws the dialog with.
 */
const OwnerProps = Schema.Struct({
  draft: AdditionDraftSchema,
  open: Schema.Boolean,
  progress: MutationProgressSchema,
});

/**
 * An owner that draws the dialog as its props say and keeps what the dialog reports to itself.
 */
const Owner = Html.component({
  message: OwnerMessage,
  model: OwnerProps,
  name: 'Owner',
  props: OwnerProps,
}).make({
  init: ($) => {
    return $.props;
  },
  update: ($) => {
    return $.model;
  },
  view: (h, model) => {
    return h.div.children(
      GroupAdditionDialog(h, {
        onClose: OwnerMessage.RequestedCloseDialog(),
        onConfirm: OwnerMessage.ClickedConfirm(),
        onEnter: (entry) => {
          return OwnerMessage.EnteredCount({
            entry,
          });
        },
        onStep: (step) => {
          return OwnerMessage.SteppedCount({
            step,
          });
        },
        props: model,
      }),
    );
  },
});

/**
 * The open dialog as the server draws it, placed in the test document: happy-dom cannot open a modal dialog, so the
 * markup is not hydrated.
 */
const openDialog = Effect.fn('openDialog')(function* (props: Omit<GroupAdditionDialogProps, 'open'>) {
  const rendered = yield* HtmlServer.renderToHtml(
    Owner,
    {
      ...props,
      open: true,
    },
    {
      budget: 0,
    },
  );

  return yield* placedServerMarkup(rendered.html);
});

/**
 * What the open dialog shows: its title, the count, its error, its choices and whether each is off.
 */
const shownDialog = (view: Element) => {
  return {
    cancel: [view.querySelector('#addition-cancel')?.textContent, view.querySelector('#addition-cancel')?.hasAttribute('disabled')],
    confirm: [view.querySelector('#addition-confirm')?.textContent, view.querySelector('#addition-confirm')?.hasAttribute('disabled')],
    count: view.querySelector('#addition-count')?.getAttribute('value'),
    error: view.querySelector('#addition-error')?.textContent,
    title: view.querySelector('#addition-title')?.textContent,
  };
};

layer(TestHost.layer())('Group addition dialog', (it) => {
  it.effect('asks how many paid images to add, one by default, with Cancel and the paid submission', () => {
    return Effect.gen(function* () {
      const view = yield* openDialog({
        draft: NEW_ADDITION,
        progress: IDLE,
      });

      assert.deepStrictEqual(shownDialog(view), {
        cancel: ['Cancel', false],
        confirm: ['Submit 1 paid image', false],
        count: '1',
        error: '',
        title: 'Add 1 image to this group?',
      });
    });
  });

  it.effect('refuses a count that is not a whole number in the limit, with the confirm off', () => {
    return Effect.gen(function* () {
      const view = yield* openDialog({
        draft: {
          entry: '0',
          isSubmitted: false,
        },
        progress: IDLE,
      });

      assert.deepStrictEqual([shownDialog(view).error, shownDialog(view).confirm[1]], [ADDITION_COPY.invalidCount, true]);
    });
  });

  it.effect('turns both choices off while the addition is submitted', () => {
    return Effect.gen(function* () {
      const view = yield* openDialog({
        draft: NEW_ADDITION,
        progress: BUSY,
      });

      assert.deepStrictEqual([shownDialog(view).cancel[1], shownDialog(view).confirm[1]], [true, true]);
    });
  });

  it.effect('shows why the submission failed as an alert', () => {
    return Effect.gen(function* () {
      const view = yield* openDialog({
        draft: NEW_ADDITION,
        progress: failedFor('The images could not be submitted.'),
      });

      assert.strictEqual(shownDialog(view).error, 'The images could not be submitted.');
    });
  });

  it.effect('draws nothing while it is closed', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(Owner, {
        draft: NEW_ADDITION,
        open: false,
        progress: IDLE,
      });

      assert.isNull(container.querySelector('dialog'));
    });
  });

  it.effect('passes every accessibility check while open, idle, refused, submitting and failed', () => {
    return Effect.gen(function* () {
      const views = yield* Effect.forEach(
        [
          {
            draft: NEW_ADDITION,
            progress: IDLE,
          },
          {
            draft: {
              entry: '',
              isSubmitted: false,
            },
            progress: IDLE,
          },
          {
            draft: NEW_ADDITION,
            progress: BUSY,
          },
          {
            draft: NEW_ADDITION,
            progress: failedFor('The images could not be submitted.'),
          },
        ],
        openDialog,
        {
          concurrency: 1,
        },
      );

      const violations = yield* Effect.forEach(views, accessibilityViolations, {
        concurrency: 1,
      });

      assert.deepStrictEqual(violations.flat(), []);
    });
  });
});
