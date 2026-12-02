// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect, Predicate } from 'effect';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { GroupStatus } from '#src/features/generations/ui/group-status/group-status.ts';
import { counts, group } from '#tests/helpers/group-states.ts';

import spinnerStyles from '@microeinhundert/studio-ui/shared/ui/spinner/spinner.module.css';

/**
 * A group of four images, one of them ready, whose progress is still followed.
 */
const GENERATING = group({
  counts: counts({
    active: 3,
    ready: 1,
  }),
  polling: {
    continuePolling: true,
  },
});

/**
 * A group that has no images yet.
 */
const EMPTY = group({
  count: 0,
  counts: counts({}),
});

/**
 * A settled group of four images, one of which failed.
 */
const FAILED = group({
  counts: counts({
    failed: 1,
    ready: 3,
  }),
});

/**
 * The progress of the given group, drawn as its page draws it.
 */
const renderedStatus = (shown: typeof GroupStateSchema.Type) => {
  return renderedView((h) => {
    return GroupStatus(h, {
      props: shown,
    });
  });
};

/**
 * What the progress shows: its name, its notice, whether a spinner turns and the bar's value out of its maximum.
 */
const shownStatus = (view: Element) => {
  const bar = view.querySelector('progress');

  return {
    bar: Predicate.isNull(bar) ? undefined : [bar.getAttribute('value'), bar.getAttribute('max')],
    label: view.querySelector('section')?.getAttribute('aria-label'),
    notice: view.querySelector('output#notice')?.textContent,
    spinner: Predicate.isNotNull(view.querySelector(`.${spinnerStyles.spinner}`)),
  };
};

layer(TestHost.layer())('Group status', (it) => {
  it.effect('shows how many images of a generating group are ready, in its notice and its bar, beside a spinner', () => {
    return Effect.gen(function* () {
      const view = yield* renderedStatus(GENERATING);

      assert.deepStrictEqual(shownStatus(view), {
        bar: ['1', '4'],
        label: 'Group progress',
        notice: '1 of 4 ready',
        spinner: true,
      });
    });
  });

  it.effect('shows a settled group of ready images without a notice, a spinner or a bar', () => {
    return Effect.gen(function* () {
      const view = yield* renderedStatus(group());

      assert.deepStrictEqual(shownStatus(view), {
        bar: undefined,
        label: 'Group progress',
        notice: '',
        spinner: false,
      });
    });
  });

  it.effect('says a group without images has none yet', () => {
    return Effect.gen(function* () {
      const view = yield* renderedStatus(EMPTY);

      assert.strictEqual(shownStatus(view).notice, 'This group has no images yet.');
    });
  });

  it.effect('announces what went wrong in a settled group with a failed image', () => {
    return Effect.gen(function* () {
      const view = yield* renderedStatus(FAILED);

      assert.strictEqual(shownStatus(view).notice, '1 unsuccessful. Failed images are not retried automatically.');
    });
  });

  it.effect('passes every accessibility check, generating, settled, empty and failed', () => {
    return Effect.gen(function* () {
      const views = yield* Effect.forEach([GENERATING, group(), EMPTY, FAILED], renderedStatus, {
        concurrency: 1,
      });

      const violations = yield* Effect.forEach(views, accessibilityViolations, {
        concurrency: 1,
      });

      assert.deepStrictEqual(violations.flat(), []);
    });
  });
});
