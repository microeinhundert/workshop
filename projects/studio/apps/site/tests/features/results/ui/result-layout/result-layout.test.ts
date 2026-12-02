// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect, Option } from 'effect';

import { ResultLayout } from '#src/features/results/ui/result-layout/result-layout.ts';
import { CITING_RESULT } from '#tests/helpers/citing-result.ts';

/**
 * The layout section of `details`.
 */
const renderedLayout = (details: typeof CITING_RESULT) => {
  return renderedView((h) => {
    return h.div.children(
      ...ResultLayout(h, {
        props: {
          details,
          image: details.previewUrl,
          scope: undefined,
        },
      }),
    );
  });
};

/**
 * The text of each element, in document order.
 */
const textsOf = (elements: Iterable<Element>) => {
  return Array.map(Array.fromIterable(elements), (element) => {
    return element.textContent;
  });
};

layer(TestHost.layer())('Result layout', (it) => {
  it.effect('draws each layout box where it lands on the image, numbered like its row', () => {
    return Effect.gen(function* () {
      const view = yield* renderedLayout(CITING_RESULT);

      const marks = Array.fromIterable(view.querySelectorAll<HTMLElement>('figure [aria-hidden] > span'));

      const placements = Array.map(marks, (mark) => {
        return Array.map(['left', 'top', 'width', 'height'], (side) => {
          return mark.style.getPropertyValue(side);
        });
      });

      assert.deepStrictEqual(placements, [
        ['10%', '25%', '50%', '50%'],
        ['10%', '25%', '', ''],
      ]);
      assert.deepStrictEqual(textsOf(marks), ['', '1']);
    });
  });

  it.effect('lists each layout row with its number, its description, and its id and source reference below it', () => {
    return Effect.gen(function* () {
      const view = yield* renderedLayout(CITING_RESULT);

      const row = view.querySelector('#layout-jacket_1');
      const paragraphs = Array.fromIterable(row?.querySelectorAll('p') ?? []);

      assert.strictEqual(row?.closest('section')?.getAttribute('aria-labelledby'), 'layout-title');
      assert.strictEqual(row?.querySelector(':scope > span')?.textContent, '1');
      assert.deepStrictEqual(textsOf(Array.take(paragraphs, 1)), ['The jacket from outfit on the person']);
      assert.deepStrictEqual(
        Option.map(Array.get(paragraphs, 1), (paragraph) => {
          return textsOf(paragraph.children);
        }),
        Option.some(['jacket_1', 'From outfit']),
      );
    });
  });

  it.effect('draws nothing for an image without a layout', () => {
    return Effect.gen(function* () {
      const view = yield* renderedLayout({
        ...CITING_RESULT,
        layout: [],
      });

      assert.isNull(view.querySelector('section'));
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedLayout(CITING_RESULT);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
