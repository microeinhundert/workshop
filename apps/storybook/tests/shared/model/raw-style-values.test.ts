import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { rawStyleValues } from '#src/shared/model/raw-style-values.ts';

/**
 * The raw values of a stylesheet alone, without where they stand.
 */
const valuesOf = (stylesheet: string) => {
  return Array.map(rawStyleValues(stylesheet), ({ value }) => {
    return value;
  });
};

describe('rawStyleValues', () => {
  it('names the line and the property of a value written out', () => {
    assert.deepStrictEqual(rawStyleValues('.action {\n  color: var(--color-paper);\n  padding: 0.75rem var(--space-2);\n}'), [
      {
        line: 3,
        property: 'padding',
        value: '0.75rem',
      },
    ]);
  });

  it('finds colours, sizes and durations, each of several values too', () => {
    assert.deepStrictEqual(valuesOf('.a { color: #f6f3ee; background: oklch(70% 0.1 200); margin: -4px 8px; gap: 0.5em 10vw; transition: opacity 200ms }'), ['#f6f3ee', 'oklch(70% 0.1 200)', '-4px', '8px', '0.5em', '10vw', '200ms']);
  });

  it('lets tokens, relations and numbers without a unit pass', () => {
    assert.deepStrictEqual(valuesOf('.a { color: var(--color-paper); inset: 0; width: 50%; line-height: 1.5; min-width: max(0px, 100vw); height: 100dvh; transition-delay: 0s; grid-template-columns: 1fr 2fr; }'), []);
  });

  it('passes over comments, texts, addresses, selectors and the conditions of media queries', () => {
    assert.deepStrictEqual(valuesOf("/* was: 4px; */ @media (min-width: 960px) { .a:hover { content: '4px'; background: url(a-4px.png); } }"), []);
  });
});
