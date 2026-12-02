// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { stylesheetCss } from '@microeinhundert/test-kit/features/views/lib/stylesheet-css.ts';
import { Array, Effect } from 'effect';

import { Chip, ChipDot } from '#src/shared/ui/chip/chip.ts';

import styles from '#src/shared/ui/chip/chip.module.css';

/**
 * The classes of the parts of a chip drawn on the given element, in the order they are drawn, and the chip's own
 * element: with a leading mark of the class `lead` when `withLeading` holds, and a trailing cross when it is `removable`.
 */
const renderedParts = Effect.fnUntraced(function* (options: { readonly removable: boolean; readonly withLeading: boolean }) {
  const view = yield* renderedView((h) => {
    return Chip(h, {
      element: h.button.attr('type', 'button'),
      leading: options.withLeading ? [h.span.class('lead')] : [],
      props: {
        label: 'Events',
        removable: options.removable,
        size: 'control',
        tone: 'field',
      },
    });
  });

  return {
    chip: view.querySelector('button'),
    parts: Array.map([...view.querySelectorAll('button > span')], (part) => {
      return part.className;
    }),
  };
});

layer(TestHost.layer())('Chip view', (it) => {
  it.effect('is drawn on the element its caller passes, with the look of its tone and size', () => {
    return Effect.gen(function* () {
      const { chip } = yield* renderedParts({
        removable: false,
        withLeading: false,
      });

      assert.strictEqual(chip?.getAttribute('type'), 'button');
      assert.strictEqual(chip?.className, `${styles.chip} ${styles.field} ${styles.control}`);
      assert.strictEqual(chip?.textContent, 'Events');
    });
  });

  it.effect('is a static span, a link or a row of a name and its value when its caller says so', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return h.div.children(
          Chip(h, {
            element: h.span,
            props: {
              label: 'Commons',
              size: 'compact',
              tone: 'glass',
            },
          }),
          Chip(h, {
            element: h.a.attr('href', '#row'),
            props: {
              label: 'row-1',
              size: 'inline',
              tone: 'field',
            },
          }),
          Chip(h, {
            element: h.div,
            props: {
              label: '2K',
              size: 'compact',
              term: 'Resolution',
              tone: 'field',
            },
          }),
        );
      });

      assert.strictEqual(view.querySelector('span')?.className, `${styles.chip} ${styles.glass} ${styles.compact}`);
      assert.strictEqual(view.querySelector('a')?.className, `${styles.chip} ${styles.field} ${styles.inline}`);
      assert.strictEqual(view.querySelector('dt')?.className, styles.term);
      assert.strictEqual(view.querySelector('dt')?.textContent, 'Resolution');
      assert.strictEqual(view.querySelector('dd')?.className, styles.label);
      assert.strictEqual(view.querySelector('dd')?.textContent, '2K');
    });
  });

  it.effect('leads with the mark its caller passes before its words, and draws no tick of its own', () => {
    return Effect.gen(function* () {
      const { parts } = yield* renderedParts({
        removable: false,
        withLeading: true,
      });

      assert.deepStrictEqual(parts, ['lead', styles.label]);
    });
  });

  it.effect('holds only its words when it has no leading mark and is not removable', () => {
    return Effect.gen(function* () {
      const { parts } = yield* renderedParts({
        removable: false,
        withLeading: false,
      });

      assert.deepStrictEqual(parts, [styles.label]);
    });
  });

  it.effect('ends with a cross after its words when it is removable', () => {
    return Effect.gen(function* () {
      const { parts } = yield* renderedParts({
        removable: true,
        withLeading: false,
      });

      assert.deepStrictEqual(parts, [styles.label, styles.remove]);
    });
  });

  it.effect('leads with a status dot in the tone of the state, hidden from assistive technology', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return Chip(h, {
          element: h.span,
          leading: [
            ChipDot(h, {
              props: {
                tone: 'warning',
              },
            }),
          ],
          props: {
            label: 'Waiting',
            size: 'compact',
            tone: 'glass',
          },
        });
      });

      const dot = view.querySelector(`.${styles.dot}`);

      assert.strictEqual(dot?.className, `${styles.dot} ${styles.warning}`);
      assert.strictEqual(dot?.getAttribute('aria-hidden'), 'true');
    });
  });

  it.effect('trims its words to the cap height in the one place that centres them', () => {
    return Effect.gen(function* () {
      yield* renderedParts({
        removable: false,
        withLeading: false,
      });

      assert.include(stylesheetCss(), 'text-box: trim-both cap alphabetic;');
    });
  });

  it.effect('is tall enough for a press as a control, as tall as its text inline, and fills with the accent while chosen', () => {
    return Effect.gen(function* () {
      yield* renderedParts({
        removable: false,
        withLeading: false,
      });

      const css = stylesheetCss();

      assert.include(css, 'min-height: var(--size-control);');
      assert.include(css, 'height: var(--size-text-chip);');
      assert.include(css, '[data-checked],');
      assert.include(css, "[aria-pressed='true'] {");
      assert.include(css, 'background-color: var(--color-accent);');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return Chip(h, {
          element: h.button.attr('type', 'button'),
          props: {
            label: 'Events',
            removable: true,
            size: 'control',
            tone: 'field',
          },
        }).attr('aria-label', 'Remove Events');
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
