// @vitest-environment happy-dom

import { Html } from '@effect/ui/html';
import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { Effect, Function, Schema } from 'effect';

import { PageShell } from '#src/shared/ui/page-shell/page-shell.ts';

import styles from '#src/shared/ui/page-shell/page-shell.module.css';

/**
 * A component that renders a page frame with a heading and one paragraph of content.
 */
const ShellHost = Html.component({
  message: Schema.Never,
  model: Schema.Struct({}),
  name: 'ShellHost',
}).make({
  init: Function.constant({}),
  update: ($) => {
    return $.model;
  },
  view: (h) => {
    return h.div(
      PageShell(h, {
        content: [h.p.children('Your groups')],
        heading: [h.header.children(h.h1.children('Groups'))],
      }),
    );
  },
});

layer(TestHost.layer())('Page shell', (it) => {
  it.effect('is the main landmark the skip link jumps to, with the heading before the content', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(ShellHost, {});

      const main = container.querySelector('main');

      assert.strictEqual(main?.id, 'main');
      assert.isTrue(main?.classList.contains(styles.page));
      assert.deepStrictEqual(
        Array.from(main?.children ?? [], (child) => {
          return child.tagName;
        }),
        ['HEADER', 'P'],
      );
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const { container } = yield* ssr(ShellHost, {});

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    });
  });
});
