import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Number, Option, pipe, String } from 'effect';

import { type Declaration, declarationsOf, stylesheetRules } from '#tests/helpers/stylesheet-rules.ts';

/**
 * The last pixel length or plain number a token's value ends in: the maximum of a `clamp(…)`, the offset of a
 * `calc(var(--x) + 112px)`, a line height such as `1.15`.
 */
const TRAILING_NUMBER = /(\d+(?:\.\d+)?)(?:px)?\)?$/u;

/**
 * Every declaration of the UI kit's tokens stylesheet, the base value of a token before the overrides of its media
 * queries.
 */
const tokenDeclarations = Effect.map(stylesheetRules, (rules) => {
  return pipe(
    rules,
    Array.filter((rule) => {
      return pipe(rule.path, String.endsWith('styles/tokens.module.css'));
    }),
    Array.flatMap(declarationsOf),
  );
});

/**
 * The number a token's value ends in, from its declaration at `index` among the declarations of that token (0 is the
 * base value); not a number when the token or the declaration is missing.
 */
const numberOf = (declarations: readonly Declaration[], name: string, index = 0): number => {
  return pipe(
    declarations,
    Array.filter(({ property }) => {
      return property === name;
    }),
    Array.get(index),
    Option.flatMap(({ value }) => {
      return pipe(value, String.match(TRAILING_NUMBER), Option.flatMap(Array.get(1)));
    }),
    Option.flatMap(Number.parse),
    Option.getOrElse(() => {
      return globalThis.Number.NaN;
    }),
  );
};

layer(NodeServices.layer)('The top bar height token', (it) => {
  it.effect('holds the title, the subline, the facts and the gaps between them', () => {
    return Effect.gen(function* () {
      const tokens = yield* tokenDeclarations;
      const lineHeight = numberOf(tokens, '--line-height-body');
      const title = numberOf(tokens, '--font-size-title') * numberOf(tokens, '--line-height-heading');
      const subline = numberOf(tokens, '--font-size-body') * lineHeight;
      const facts = numberOf(tokens, '--font-size-label') * lineHeight;
      const needed = title + numberOf(tokens, '--space-1') + subline + numberOf(tokens, '--space-2') + facts;

      assert.isAtLeast(numberOf(tokens, '--size-topbar'), needed, 'raise --size-topbar in tokens.module.css: the title, the one-line subline and the facts of a page header no longer fit under it');
    });
  });

  it.effect('holds the row the controls wrap to up to the tablet width', () => {
    return Effect.gen(function* () {
      const tokens = yield* tokenDeclarations;
      const base = numberOf(tokens, '--size-topbar');
      const wrapped = numberOf(tokens, '--size-topbar', 1);

      assert.isAtLeast(wrapped - base, numberOf(tokens, '--size-touch'), 'raise the tablet --size-topbar in tokens.module.css: the wrapped controls row of a page header no longer fits under it');
    });
  });
});
