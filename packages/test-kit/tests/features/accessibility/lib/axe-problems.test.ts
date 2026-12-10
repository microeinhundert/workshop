import { assert, describe, it } from '@effect/vitest';
import type { ImpactValue, Result } from 'axe-core';
import { Array } from 'effect';

import { axeProblems, axeTags, WCAG_22_AA } from '#src/features/accessibility/lib/axe-problems.ts';

/**
 * A violation of `rule` by the elements at `targets`, as axe reports it.
 */
const violation = (rule: string, impact: ImpactValue, targets: readonly Result['nodes'][number]['target'][]): Result => {
  return {
    description: `${rule} description`,
    help: `${rule} help`,
    helpUrl: `https://dequeuniversity.com/rules/axe/${rule}`,
    id: rule,
    impact,
    nodes: Array.map(targets, (target) => {
      return {
        all: [],
        any: [],
        html: '<button></button>',
        none: [],
        target,
      };
    }),
    tags: ['wcag2aa'],
  };
};

describe('Axe checks', () => {
  describe('The axe tags', () => {
    it('hold every success criterion of levels A and AA from WCAG 2.0, 2.1 and 2.2', () => {
      assert.deepStrictEqual(WCAG_22_AA, ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
      assert.deepStrictEqual(axeTags({}), WCAG_22_AA);
    });

    it('add the best practices where asked', () => {
      assert.deepStrictEqual(
        axeTags({
          bestPractices: true,
        }),
        [...WCAG_22_AA, 'best-practice'],
      );
    });
  });

  describe('The axe problems', () => {
    it('report each violation with its rule, impact, help and every element breaking it', () => {
      assert.deepStrictEqual(axeProblems([violation('color-contrast', 'serious', [['.eyebrow'], ['#title']]), violation('target-size', null, [[['my-widget', 'button']]])]), [
        'axe color-contrast (serious): color-contrast help at .eyebrow, #title',
        'axe target-size (unknown impact): target-size help at my-widget >> button',
      ]);
    });

    it('name where they were found when asked to', () => {
      assert.deepStrictEqual(axeProblems([violation('button-name', 'critical', [['#save']])], '/guide/ (dark)'), ['/guide/ (dark): axe button-name (critical): button-name help at #save']);
    });
  });
});
