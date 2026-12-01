import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Schema } from 'effect';

import { CapturedInteractionSchema, CapturedLoadSchema, type CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { assetSizes, mergedBudget, performanceBudget, PerformanceBudgetFileSchema } from '#src/features/capture/model/performance-budget.ts';

/**
 * The Web Vitals of a quick page load.
 */
const VITALS = {
  cls: 0.01,
  fcp: 120,
  lcp: 180,
  tbt: 0,
  ttfb: 40,
};

/**
 * Two loads that share the script of the Site and a stylesheet, one with a chunk of its own, and an interaction.
 */
const CAPTURED: readonly CapturedPage[] = [
  CapturedLoadSchema.make({
    assets: [
      {
        bytes: 3000,
        gzipBytes: 1000,
        path: '/assets/studio.js',
      },
      {
        bytes: 900,
        gzipBytes: 300,
        path: '/assets/studio.css',
      },
    ],
    name: 'library/home',
    path: '/',
    vitals: VITALS,
  }),
  CapturedInteractionSchema.make({
    inp: 48,
    name: 'library/viewer',
  }),
  CapturedLoadSchema.make({
    assets: [
      {
        bytes: 3000,
        gzipBytes: 1000,
        path: '/assets/studio.js',
      },
      {
        bytes: 600,
        gzipBytes: 200,
        path: '/assets/group.js',
      },
      {
        bytes: 900,
        gzipBytes: 300,
        path: '/assets/studio.css',
      },
    ],
    name: 'groups/groups',
    path: '/groups',
    vitals: {
      ...VITALS,
      lcp: 240,
    },
  }),
];

describe('Performance budget', () => {
  it('counts every script and stylesheet once, however many pages load it', () => {
    const { bundle } = performanceBudget(CAPTURED);

    assert.deepStrictEqual(bundle, {
      cssGzipBytes: 300,
      jsGzipBytes: 1200,
    });
  });

  it('measures the size of every script and stylesheet by its path, once', () => {
    assert.deepStrictEqual(assetSizes(CAPTURED), {
      '/assets/group.js': 200,
      '/assets/studio.css': 300,
      '/assets/studio.js': 1000,
    });
  });

  it('keeps the vitals of every load and the delay of every interaction by their names', () => {
    const { interactions, loads } = performanceBudget(CAPTURED);

    assert.deepStrictEqual(interactions, {
      'library/viewer': {
        inp: 48,
      },
    });
    assert.deepStrictEqual(loads, {
      'groups/groups': {
        ...VITALS,
        lcp: 240,
      },
      'library/home': VITALS,
    });
  });

  it.effect('reads a budget file back as it was written', () => {
    return Effect.gen(function* () {
      const budget = performanceBudget(CAPTURED);
      const text = yield* Schema.encodeEffect(PerformanceBudgetFileSchema)(budget);

      const read = yield* Schema.decodeEffect(PerformanceBudgetFileSchema)(text);

      assert.deepStrictEqual(read, budget);
    });
  });

  it('is empty when nothing was captured', () => {
    assert.deepStrictEqual(performanceBudget([]), {
      bundle: {
        cssGzipBytes: 0,
        jsGzipBytes: 0,
      },
      interactions: {},
      loads: {},
    });
  });

  it('replaces the entries of the captured states and the totals and keeps the other states of the earlier budget', () => {
    const earlier = performanceBudget(CAPTURED);

    const measured = performanceBudget([
      CapturedLoadSchema.make({
        assets: [],
        name: 'library/home',
        path: '/',
        vitals: {
          ...VITALS,
          lcp: 999,
        },
      }),
    ]);

    const merged = mergedBudget(measured, Option.some(earlier), ['library']);

    assert.deepStrictEqual(merged.bundle, measured.bundle);
    assert.deepStrictEqual(merged.interactions, {});
    assert.deepStrictEqual(merged.loads, {
      'groups/groups': {
        ...VITALS,
        lcp: 240,
      },
      'library/home': {
        ...VITALS,
        lcp: 999,
      },
    });
  });

  it('is the measured budget when no earlier budget exists', () => {
    const measured = performanceBudget(CAPTURED);

    assert.deepStrictEqual(mergedBudget(measured, Option.none(), ['library']), measured);
  });
});
