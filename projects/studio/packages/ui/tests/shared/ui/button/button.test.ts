// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { ButtonControl, ButtonLink } from '#src/shared/ui/button/button.ts';

layer(TestHost.layer())('Button view', (it) => {
  it.effect('draws its variant, filling its row when wide, and keeps the class that places it', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return ButtonControl(h, {
          props: {
            isWide: true,
            variant: 'danger',
          },
        })
          .class('placed')
          .children('Delete');
      });

      assert.match(view.querySelector('button')?.className ?? '', /^button_\w+ danger_\w+ wide_\w+ placed$/u);
      assert.strictEqual(view.querySelector('button')?.getAttribute('type'), 'button');
    });
  });

  it.effect('draws a text button as an underlined label', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return ButtonControl(h, {
          props: {
            variant: 'text',
          },
        }).children('Cancel');
      });

      assert.match(view.querySelector('button')?.className ?? '', /^text_\w+$/u);
    });
  });

  it.effect('leads a button link to its destination', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return ButtonLink(h, {
          props: {
            href: '/groups',
            variant: 'secondary',
          },
        }).children('Groups');
      });

      assert.strictEqual(view.querySelector('a')?.getAttribute('href'), '/groups');
      assert.match(view.querySelector('a')?.className ?? '', /^button_\w+ secondary_\w+$/u);
    });
  });

  it.effect('passes every accessibility check as a button and as a link', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div.children(
          ButtonControl(h, {
            props: {
              variant: 'primary',
            },
          }).children('Save'),
          ButtonLink(h, {
            props: {
              href: '/groups',
              variant: 'secondary',
            },
          }).children('Groups'),
        );
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
