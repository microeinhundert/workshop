import { assert, describe, it } from '@effect/vitest';
import type { ImpactValue, Result } from 'axe-core';
import { Array } from 'effect';

import { axeProblems, screenshotProblem } from '#src/features/capture/model/page-checks.ts';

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

describe('Page checks', () => {
  it('reports each axe violation with its rule, impact, help and every element breaking it', () => {
    assert.deepStrictEqual(axeProblems([violation('color-contrast', 'serious', [['.eyebrow'], ['#title']]), violation('target-size', null, [[['my-widget', 'button']]])]), [
      'axe color-contrast (serious): color-contrast help at .eyebrow, #title',
      'axe target-size (unknown impact): target-size help at my-widget >> button',
    ]);
  });

  it('reports a failed screenshot by the first line of its message, without terminal colours', () => {
    const error = new Error('\u001B[31mExpected an image 768px by 1024px, received 768px by 1100px.\u001B[39m\n\n  Snapshot: result-details.768.png');

    assert.strictEqual(screenshotProblem(error), 'screenshot: Expected an image 768px by 1024px, received 768px by 1100px.');
  });

  it('reports a thrown value that is not an error by its text', () => {
    assert.strictEqual(screenshotProblem('the page closed\nwhile comparing'), 'screenshot: the page closed');
  });
});
