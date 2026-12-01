// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@studio/test-kit/features/views/lib/rendered-view.ts';
import { stylesheetCss } from '@studio/test-kit/features/views/lib/stylesheet-css.ts';
import { Array, Effect } from 'effect';

import { Chip } from '#src/shared/ui/chip/chip.ts';

import styles from '#src/shared/ui/chip/chip.module.css';

/**
 * The classes of the parts of a chip, in the order they are drawn, and the chip's own class: with a leading mark of the
 * class `lead` when `withLeading` holds, and a trailing cross when it is `removable`.
 */
const renderedParts = Effect.fnUntraced(function* (options: { readonly removable: boolean; readonly withLeading: boolean }) {
  const view = yield* renderedView((h) => {
    return Chip(h, {
      leading: options.withLeading ? [h.span.class('lead')] : [],
      props: {
        label: 'Events',
        removable: options.removable,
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
  it.effect('is a button of the chip look that submits nothing', () => {
    return Effect.gen(function* () {
      const { chip } = yield* renderedParts({
        removable: false,
        withLeading: false,
      });

      assert.strictEqual(chip?.getAttribute('type'), 'button');
      assert.strictEqual(chip?.className, styles.chip);
      assert.strictEqual(chip?.textContent, 'Events');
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

  it.effect('is tall enough for a press and fills with the accent while chosen', () => {
    return Effect.gen(function* () {
      yield* renderedParts({
        removable: false,
        withLeading: false,
      });

      const css = stylesheetCss();

      assert.include(css, 'min-height: var(--size-control);');
      assert.include(css, '[data-checked],');
      assert.include(css, "[aria-pressed='true'] {");
      assert.include(css, 'background-color: var(--color-accent);');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return Chip(h, {
          leading: [],
          props: {
            label: 'Events',
            removable: true,
          },
        }).attr('aria-label', 'Remove Events');
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
