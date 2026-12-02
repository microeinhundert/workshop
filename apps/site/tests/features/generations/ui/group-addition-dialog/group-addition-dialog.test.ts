// @vitest-environment happy-dom

import { UiSchema } from '@effect/ui';
import { Html, HtmlServer } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { BUSY, failedFor, IDLE, MutationProgressSchema } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { placedServerMarkup } from '@microeinhundert/test-kit/features/views/lib/server-markup.ts';
import { Effect, Schema } from 'effect';

import { COUNT_RANGE_MESSAGE } from '#src/features/drafts/model/group-request-count.ts';
import { GroupAdditionDialog, type GroupAdditionDialogProps } from '#src/features/generations/ui/group-addition-dialog/group-addition-dialog.ts';
import { AdditionDraftSchema } from '#src/features/generations/ui/group-addition/group-addition-messages.ts';
import { additionDraft, AdditionValidation, NEW_ADDITION } from '#src/features/generations/ui/group-addition/group-addition-state.ts';

/**
 * What the owner of the dialog hears: a close, a submit, a typed count, leaving the count and a step.
 */
const OwnerMessage = UiSchema.TaggedEnum({
  EnteredCount: {
    entry: Schema.String,
  },
  LeftCount: {},
  RequestedCloseDialog: {},
  SteppedCount: {
    step: Schema.Literals([-1, 1]),
  },
  SubmittedAddition: {},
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
        onEnter: (entry) => {
          return OwnerMessage.EnteredCount({
            entry,
          });
        },
        onLeave: OwnerMessage.LeftCount(),
        onStep: (step) => {
          return OwnerMessage.SteppedCount({
            step,
          });
        },
        onSubmit: OwnerMessage.SubmittedAddition(),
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
    countError: view.querySelector('[role="alert"]:not(#addition-error)')?.textContent,
    error: view.querySelector('#addition-error')?.textContent,
    invalid: view.querySelector('#addition-count')?.getAttribute('aria-invalid'),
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
        countError: undefined,
        error: '',
        invalid: null,
        title: 'Add 1 image to this group?',
      });
    });
  });

  it.effect('refuses a count that is not a whole number in the limit once a submit was tried, marking the field invalid', () => {
    return Effect.gen(function* () {
      const draft = additionDraft('0', false);

      const view = yield* openDialog({
        draft: {
          ...draft,
          form: AdditionValidation.submit(draft.form),
        },
        progress: IDLE,
      });

      assert.deepStrictEqual([shownDialog(view).countError, shownDialog(view).invalid, shownDialog(view).error], [COUNT_RANGE_MESSAGE, 'true', '']);
    });
  });

  it.effect('waits to show the error of a refused count until the field is left or a submit is tried', () => {
    return Effect.gen(function* () {
      const view = yield* openDialog({
        draft: additionDraft('0', false),
        progress: IDLE,
      });

      assert.deepStrictEqual([shownDialog(view).countError, shownDialog(view).invalid], [undefined, null]);
    });
  });

  it.effect('submits the form with the confirm, which is its submit button', () => {
    return Effect.gen(function* () {
      const view = yield* openDialog({
        draft: NEW_ADDITION,
        progress: IDLE,
      });

      const confirm = view.querySelector('#addition-confirm');

      assert.deepStrictEqual([confirm?.getAttribute('type'), confirm?.closest('form')?.tagName, view.querySelector('#addition-cancel')?.getAttribute('type')], ['submit', 'FORM', 'button']);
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
            draft: additionDraft('', false),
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
