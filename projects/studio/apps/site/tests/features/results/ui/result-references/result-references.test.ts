// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Array, Effect } from 'effect';

import { ResultReferences } from '#src/features/results/ui/result-references/result-references.ts';
import { OUTFIT_REFERENCE, PERSON_REFERENCE, RESULT_REFERENCES, SCENE_REFERENCE } from '#tests/helpers/result-references.ts';

/**
 * The references section of {@link RESULT_REFERENCES}, drawn as its stand-in when `isPlaceholder`.
 */
const renderedReferences = (isPlaceholder: boolean) => {
  return renderedView((h) => {
    return h.div.children(
      ...ResultReferences(h, {
        props: {
          isPlaceholder,
          references: RESULT_REFERENCES,
          scope: undefined,
        },
      }),
    );
  });
};

layer(TestHost.layer())('Result references', (it) => {
  it.effect('shows the references in a grid, each with its label and a labelled download of its original', () => {
    return Effect.gen(function* () {
      const view = yield* renderedReferences(false);

      const downloads = Array.map(Array.fromIterable(view.querySelectorAll('a[download]')), (link) => {
        return [link.id, link.getAttribute('aria-label'), link.getAttribute('href')];
      });

      const captions = Array.map(Array.fromIterable(view.querySelectorAll('figcaption')), (caption) => {
        return caption.textContent;
      });

      assert.strictEqual(view.querySelector('#references-title')?.textContent, 'References');
      assert.deepStrictEqual(captions, ['Scene', 'Person', 'outfit']);
      assert.deepStrictEqual(downloads, [
        ['reference-download-1', 'Download the original Scene image', SCENE_REFERENCE.downloadUrl],
        ['reference-download-2', 'Download the original Person image', PERSON_REFERENCE.downloadUrl],
        ['reference-download-3', 'Download the original outfit image', OUTFIT_REFERENCE.downloadUrl],
      ]);
    });
  });

  it.effect('draws blank tiles without downloads while the references load', () => {
    return Effect.gen(function* () {
      const view = yield* renderedReferences(true);

      assert.lengthOf(view.querySelectorAll('li'), 3);
      assert.lengthOf(view.querySelectorAll('a[download]'), 0);
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedReferences(false);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
