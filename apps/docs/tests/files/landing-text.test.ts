import { assert, describe, it } from '@effect/vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { CodeText } from '#src/shared/ui/landing-text.tsx';
import { SentenceText } from '#src/shared/ui/sentence-text.tsx';

describe('The texts of the landing page', () => {
  it('sets what a sentence quotes as code, in its place among the words', () => {
    const markup = renderToStaticMarkup(
      createElement(SentenceText, {
        text: 'Run `sync`, then `sync` again.',
      }),
    );

    assert.strictEqual(markup, 'Run <code class="font-mono text-[0.9em] text-fd-foreground">sync</code>, then <code class="font-mono text-[0.9em] text-fd-foreground">sync</code> again.');
  });

  it('keeps the words of a line of code together, and lets a name break after a slash', () => {
    const markup = renderToStaticMarkup(
      createElement(CodeText, {
        text: 'add @demo/kit',
      }),
    );

    assert.strictEqual(
      markup,
      '<span><span class="inline-block max-w-full"><span><span class="inline-block max-w-full wrap-anywhere">add</span></span></span></span><span> <span class="inline-block max-w-full"><span><span class="inline-block max-w-full wrap-anywhere">@demo/</span></span><span><wbr/><span class="inline-block max-w-full wrap-anywhere">kit</span></span></span></span>',
    );
  });
});
