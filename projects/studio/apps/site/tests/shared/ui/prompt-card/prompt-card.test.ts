// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { accessibilityViolations } from '@microeinhundert/test-kit/features/views/lib/accessibility.ts';
import { renderedView } from '@microeinhundert/test-kit/features/views/lib/rendered-view.ts';
import { Effect } from 'effect';

import { PromptCardSection } from '#src/shared/ui/prompt-card/prompt-card.ts';

/**
 * A prompt card of `text`, drawn as its stand-in when `isPlaceholder`.
 */
const renderedCard = (text: null | string, isPlaceholder: boolean) => {
  return renderedView((h) => {
    return PromptCardSection(h, {
      props: {
        isPlaceholder,
        label: 'Prompt',
        labelledBy: 'prompt-title',
        note: 'As submitted',
        text,
      },
    });
  });
};

layer(TestHost.layer())('Prompt card', (it) => {
  it.effect('shows the prompt under its label and note, in a section its label names', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCard('A person in a red coat', false);

      assert.strictEqual(view.querySelector('section')?.getAttribute('aria-labelledby'), 'prompt-title');
      assert.strictEqual(view.querySelector('#prompt-title')?.textContent, 'Prompt');
      assert.strictEqual(view.querySelector('p')?.textContent, 'As submitted');
      assert.strictEqual(view.querySelector('pre')?.textContent, 'A person in a red coat');
    });
  });

  it.effect('says when there is no prompt, and draws its text as a shimmering stand-in while it loads', () => {
    return Effect.gen(function* () {
      const empty = yield* renderedCard(null, false);
      const loading = yield* renderedCard('A stand-in prompt', true);

      assert.strictEqual(empty.querySelector('pre')?.textContent, 'No prompt available.');
      assert.strictEqual(loading.querySelector('pre')?.textContent, 'A stand-in prompt');
      assert.isNotNull(loading.querySelector('pre [aria-hidden="true"]'));
    });
  });

  it.effect('passes every accessibility check', () => {
    return Effect.gen(function* () {
      const view = yield* renderedCard('A person in a red coat', false);

      const violations = yield* accessibilityViolations(view);

      assert.deepStrictEqual(violations, []);
    });
  });
});
