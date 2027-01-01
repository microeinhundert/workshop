import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';

import { lookIn, type Scheme } from '#src/features/map/model/look.ts';

/**
 * A stylesheet with each kind of value.
 */
const STYLESHEET = unindent`
  :root {
    --color-ink: light-dark(#17171a, #f2f2ee);
    --color-mark: var(--color-ink);
    --spacing-name: -0.005em;
    --target: 24px;
    --shadow-block: 0 1px 2px #0000000f, 0 6px 20px -8px var(--color-ink);
  }

  @media (pointer: coarse) {
    :root {
      --target: 44px;
    }
  }
`;

describe('The look in a stylesheet', () => {
  it.each<{
    readonly color: string;
    readonly scheme: Scheme;
  }>([
    { color: '#17171a', scheme: 'light' },
    { color: '#f2f2ee', scheme: 'dark' },
  ])('has the $scheme colours, also through another token', ({ color, scheme }) => {
    const look = lookIn(STYLESHEET, scheme);

    assert.strictEqual(look.color('color-ink'), color);
    assert.strictEqual(look.color('color-mark'), color);
  });

  it('has sizes without their unit, as a mouse gets them', () => {
    const look = lookIn(STYLESHEET, 'light');

    assert.strictEqual(look.size('spacing-name'), -0.005);
    assert.strictEqual(look.size('target'), 24);
  });

  it('names a token that the stylesheet does not have', () => {
    assert.throws(() => {
      lookIn(STYLESHEET, 'light').color('color-moon');
    }, 'The stylesheet has no token --color-moon');
  });

  it('puts every other token and both schemes into a value that has several', () => {
    const look = lookIn('  --both: var(--one) var(--two);\n  --one: light-dark(#111111, #222222);\n  --two: light-dark(#333333, #444444);\n', 'dark');

    assert.strictEqual(look.color('both'), '#222222 #444444');
  });

  it('has every shadow of a box', () => {
    assert.deepStrictEqual(lookIn(STYLESHEET, 'dark').shadows('shadow-block'), [
      { blur: 2, color: '#0000000f', down: 1, spread: 0 },
      {
        blur: 20,
        color: '#f2f2ee',
        down: 6,
        spread: -8,
      },
    ]);
  });
});
