// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { LookupTable } from '@studio/effect-kit';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@studio/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { PROMPT_NOTES } from '#src/features/results/model/prompt-notes.ts';
import { ResultPrompt } from '#src/features/results/ui/result-prompt.ts';
import { CITING_RESULT } from '#tests/helpers/citing-result.ts';

/**
 * The prompt section of `details`, drawn as its stand-in when `isPlaceholder`.
 */
const renderedPrompt = (details: typeof CITING_RESULT, isPlaceholder: boolean) => {
  return renderedView((h) => {
    return h.div.children(
      ResultPrompt(h, {
        props: {
          details,
          isPlaceholder,
          label: 'Prompt',
          notes: PROMPT_NOTES,
          scope: undefined,
        },
      }),
    );
  });
};

layer(TestHost.layer())('Result prompt', (it) => {
  it.effect('shows the prompt with its citations as chips under the note of its source', () => {
    return Effect.gen(function* () {
      const view = yield* renderedPrompt(CITING_RESULT, false);

      assert.strictEqual(view.querySelector('section')?.getAttribute('aria-labelledby'), 'prompt-title');
      assert.strictEqual(view.querySelector('p')?.textContent, LookupTable.get(PROMPT_NOTES, 'submitted'));
      assert.strictEqual(view.querySelector('pre')?.textContent, 'Edit Scene so Person wears outfit. Place 1jacket_1 on <hair_1>.');
    });
  });

  it.effect('says there is no prompt when it is empty, and shimmers while it loads', () => {
    return Effect.gen(function* () {
      const empty = yield* renderedPrompt(
        {
          ...CITING_RESULT,
          prompt: {
            source: 'submitted',
            text: '',
          },
        },
        false,
      );

      const loading = yield* renderedPrompt(CITING_RESULT, true);

      assert.strictEqual(empty.querySelector('pre')?.textContent, 'No prompt available.');
      assert.isNotNull(loading.querySelector('pre [aria-hidden="true"]'));
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedPrompt(CITING_RESULT, false);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
