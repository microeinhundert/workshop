import { assert, describe, it } from '@effect/vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { CommandText, LandingText } from '#src/shared/ui/landing-text.tsx';

describe('The texts of the landing page', () => {
  it('sets what a sentence quotes as code, in its place among the words', () => {
    const markup = renderToStaticMarkup(
      createElement(LandingText, {
        text: 'Run `sync`, then `sync` again.',
      }),
    );

    assert.strictEqual(markup, 'Run <code class="font-mono text-[0.9em] text-fd-foreground">sync</code>, then <code class="font-mono text-[0.9em] text-fd-foreground">sync</code> again.');
  });

  it('keeps the words of a command together, and lets a name break after a slash', () => {
    const markup = renderToStaticMarkup(
      createElement(CommandText, {
        command: 'add @demo/kit',
      }),
    );

    assert.strictEqual(
      markup,
      '<span><span class="inline-block max-w-full"><span><span class="whitespace-nowrap">add</span></span></span></span><span> <span class="inline-block max-w-full"><span><span class="whitespace-nowrap">@demo/</span></span><span><wbr/><span class="whitespace-nowrap">kit</span></span></span></span>',
    );
  });
});
