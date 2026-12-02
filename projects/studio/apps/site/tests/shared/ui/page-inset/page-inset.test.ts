// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

import styles from '#src/shared/ui/page-inset/page-inset.module.css';

layer(TestHost.layer())('Page inset', (it) => {
  it.effect('insets the content it holds to the width it is given', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div(
          PageInset(h, {
            props: {
              width: 'page',
            },
          }).children(h.p.children('Your library')),
          PageInset(h, {
            props: {
              width: 'column',
            },
          }),
          PageInset(h, {
            props: {
              width: 'full',
            },
          }),
        );
      });

      const insets = Array.from(view.querySelectorAll(':scope > div > div'), (inset) => {
        return inset.className;
      });

      assert.deepStrictEqual(insets, [styles.page, styles.column, styles.full]);
      assert.strictEqual(view.querySelector(`.${styles.page} > p`)?.textContent, 'Your library');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return PageInset(h, {
          props: {
            width: 'page',
          },
        }).children(h.p.children('Your library'));
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
