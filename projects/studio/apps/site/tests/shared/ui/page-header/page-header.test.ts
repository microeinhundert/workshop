// @vitest-environment happy-dom

import { Html } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect, Schema } from 'effect';

import { PageHeader } from '#src/shared/ui/page-header/page-header.ts';

import styles from '#src/shared/ui/page-header/page-header.module.css';

/**
 * The head a test renders: where its back button leads, if anywhere, and whether it sticks.
 */
const HeaderModel = Schema.Struct({
  back: Schema.optionalKey(Schema.String),
  sticky: Schema.Boolean,
});

/**
 * A component that renders the head of a page titled "Connection" with its subline, its facts and one control.
 */
const HeaderHost = Html.component({
  message: Schema.Never,
  model: HeaderModel,
  name: 'HeaderHost',
  props: HeaderModel,
}).make({
  init: ($) => {
    return $.props;
  },
  update: ($) => {
    return $.model;
  },
  view: (h, model) => {
    return h.div(
      PageHeader(h, {
        controls: [h.button.attr('type', 'button').children('Select')],
        facts: ['Connected'],
        props: {
          ...model,
          subline: 'Keep creating in chat.',
          title: 'Connection',
        },
      }),
    );
  },
});

/**
 * Renders the head on the server and hydrates it; succeeds with its `header`.
 */
const renderedHeader = Effect.fn('renderedHeader')(function* (model: typeof HeaderModel.Type) {
  const { container } = yield* ssr(HeaderHost, model);

  return container.querySelector('header');
});

layer(TestHost.layer())('Page header', (it) => {
  it.effect('shows the title, the subline, the facts and the controls of the page', () => {
    return Effect.gen(function* () {
      const header = yield* renderedHeader({
        sticky: false,
      });

      assert.deepStrictEqual(
        [header?.querySelector('h1')?.textContent, header?.querySelector(`.${styles.subline}`)?.textContent, header?.querySelector(`.${styles.facts}`)?.textContent, header?.querySelector('button')?.textContent],
        ['Connection', 'Keep creating in chat.', 'Connected', 'Select'],
      );
    });
  });

  it.effect('floats over a page of images and sticks in the flow of a page of text', () => {
    return Effect.gen(function* () {
      const floating = yield* renderedHeader({
        sticky: false,
      });

      const sticky = yield* renderedHeader({
        sticky: true,
      });

      assert.deepStrictEqual([floating?.classList.contains(styles.sticky), sticky?.classList.contains(styles.sticky)], [false, true]);
    });
  });

  it.effect('leads back to the page it was opened from only when it names one', () => {
    return Effect.gen(function* () {
      const opened = yield* renderedHeader({
        back: '/groups',
        sticky: false,
      });

      const top = yield* renderedHeader({
        sticky: false,
      });

      assert.strictEqual(opened?.querySelector('a[aria-label="Back"]')?.getAttribute('href'), '/groups');
      assert.isNull(top?.querySelector('a'));
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const header = yield* renderedHeader({
        back: '/groups',
        sticky: true,
      });

      assert.isNotNull(header);

      const violations = yield* accessibilityViolations(header ?? document.body);

      assert.deepStrictEqual(violations, []);
    });
  });
});
