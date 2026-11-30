// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@studio/test-kit/features/views/lib/rendered-view.ts';
import { stylesheetCss } from '@studio/test-kit/features/views/lib/stylesheet-css.ts';
import { Array, Effect } from 'effect';

import { Chip, type ChipMark } from '#src/shared/ui/chip/chip.ts';

import styles from '#src/shared/ui/chip/chip.module.css';

/**
 * The classes of the parts of a chip with the given mark, in the order they are drawn, and the chip's own class.
 */
const renderedParts = Effect.fnUntraced(function* (mark: ChipMark) {
  const view = yield* renderedView((h) => {
    return Chip(h, {
      props: {
        label: 'Events',
        mark,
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
      const { chip } = yield* renderedParts('check');

      assert.strictEqual(chip?.getAttribute('type'), 'button');
      assert.strictEqual(chip?.className, styles.chip);
      assert.strictEqual(chip?.textContent, 'Events');
    });
  });

  it.effect('leads with a tick before its words when it marks a choice', () => {
    return Effect.gen(function* () {
      const { parts } = yield* renderedParts('check');

      assert.deepStrictEqual(parts, [styles.check, styles.label]);
    });
  });

  it.effect('ends with a cross after its words when it marks a removal', () => {
    return Effect.gen(function* () {
      const { parts } = yield* renderedParts('remove');

      assert.deepStrictEqual(parts, [styles.label, styles.remove]);
    });
  });

  it.effect('is tall enough for a press and fills with the accent while chosen', () => {
    return Effect.gen(function* () {
      yield* renderedParts('check');

      const css = stylesheetCss();

      assert.include(css, 'min-height: var(--size-control);');
      assert.include(css, '[data-checked] {');
      assert.include(css, 'background-color: var(--color-accent);');
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedView((h) => {
        return Chip(h, {
          props: {
            label: 'Events',
            mark: 'remove',
          },
        }).attr('aria-label', 'Remove Events');
      });

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
