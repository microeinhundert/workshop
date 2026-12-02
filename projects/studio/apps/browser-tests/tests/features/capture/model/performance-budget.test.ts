import { assert, describe, it } from '@effect/vitest';
import { Effect, Option, Record, Schema } from 'effect';

import { CapturedInteractionSchema, CapturedLoadSchema, type CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { assetSizes, BundleBudgetFileSchema, joinedBudget, performanceBudget, stateBudget, StateBudgetFileSchema } from '#src/features/capture/model/performance-budget.ts';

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
        path: '/assets/hydrate.js',
      },
      {
        bytes: 900,
        gzipBytes: 300,
        path: '/assets/studio-ZyXw9876.css',
      },
    ],
    build: Option.none(),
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
        path: '/assets/hydrate.js',
      },
      {
        bytes: 600,
        gzipBytes: 200,
        path: '/assets/group-QwEr5678.js',
      },
      {
        bytes: 900,
        gzipBytes: 300,
        path: '/assets/studio-ZyXw9876.css',
      },
    ],
    build: Option.none(),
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
      '/assets/group-QwEr5678.js': 200,
      '/assets/hydrate.js': 1000,
      '/assets/studio-ZyXw9876.css': 300,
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

  it.effect('reads the bundle and state budget files back as they were written', () => {
    return Effect.gen(function* () {
      const budget = performanceBudget(CAPTURED);
      const bundle = yield* Schema.encodeEffect(BundleBudgetFileSchema)(budget.bundle);
      const state = yield* Schema.encodeEffect(StateBudgetFileSchema)(stateBudget(budget, 'library'));

      const readBundle = yield* Schema.decodeEffect(BundleBudgetFileSchema)(bundle);
      const readState = yield* Schema.decodeEffect(StateBudgetFileSchema)(state);

      assert.deepStrictEqual(readBundle, budget.bundle);
      assert.deepStrictEqual(readState, stateBudget(budget, 'library'));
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

  it('keeps in the budget of a state only the loads and interactions of that state', () => {
    const budget = performanceBudget(CAPTURED);

    assert.deepStrictEqual(stateBudget(budget, 'library'), {
      interactions: {
        'library/viewer': {
          inp: 48,
        },
      },
      loads: {
        'library/home': VITALS,
      },
    });
    assert.deepStrictEqual(stateBudget(budget, 'no-key'), {
      interactions: {},
      loads: {},
    });
  });

  it('joins the bundle and the state budgets into the budget they were split from, entries in alphabetical order', () => {
    const budget = performanceBudget(CAPTURED);

    const joined = joinedBudget(budget.bundle, [stateBudget(budget, 'library'), stateBudget(budget, 'groups')]);

    assert.deepStrictEqual(joined, budget);
    assert.deepStrictEqual(Record.keys(joined.loads), ['groups/groups', 'library/home']);
  });
});
