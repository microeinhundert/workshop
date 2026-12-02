// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { IconButton, IconButtonLink } from '#src/shared/ui/icon-button/icon-button.ts';

layer(TestHost.layer())('Icon button view', (it) => {
  it.effect('shows its label as its tooltip and draws its size and tone', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return IconButton(h, {
          props: {
            label: 'Delete',
            size: 'large',
            tone: 'danger',
          },
        }).class('placed');
      });

      const button = view.querySelector('button');

      assert.strictEqual(button?.getAttribute('title'), 'Delete');
      assert.match(button?.className ?? '', /^button_\w+ danger_\w+ large_\w+ placed$/u);
    });
  });

  it.effect('names a link by its label and keeps its destination', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return IconButtonLink(h, {
          props: {
            href: '/groups',
            label: 'Back',
          },
        });
      });

      const link = view.querySelector('a');

      assert.strictEqual(link?.getAttribute('aria-label'), 'Back');
      assert.strictEqual(link?.getAttribute('href'), '/groups');
    });
  });

  it.effect('passes every accessibility check as a button and as a link', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div.children(
          IconButton(h, {
            props: {
              label: 'Refresh status',
            },
          }),
          IconButtonLink(h, {
            props: {
              href: '/groups',
              label: 'Back',
            },
          }),
        );
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
