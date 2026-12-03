import { assert, describe, it } from '@effect/vitest';
import { Option, Struct } from 'effect';

import { CapturedCheckSchema, CapturedInteractionSchema, CapturedLoadSchema, type CapturedPage } from '#src/features/capture/model/captured-page.ts';
import { performanceBudget } from '#src/features/capture/model/performance-budget.ts';
import { measuredSummary, verificationProblems } from '#src/features/capture/model/verification.ts';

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
 * A load of the home page with the Site's script and stylesheet.
 */
const HOME = CapturedLoadSchema.make({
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
});

/**
 * An interaction opening the viewer.
 */
const VIEWER = CapturedInteractionSchema.make({
  inp: 48,
  name: 'library/viewer',
});

/**
 * The budget of a capture of the home page and the viewer, which a capture exactly like it holds to.
 */
const BUDGET = performanceBudget([HOME, VIEWER]);

/**
 * A capture like the budget's, with its loads and interactions changed.
 */
const capturedWith = (vitals: typeof VITALS, inp: number): readonly CapturedPage[] => {
  return [
    CapturedLoadSchema.make({
      ...HOME,
      vitals,
    }),
    CapturedInteractionSchema.make({
      inp,
      name: VIEWER.name,
    }),
  ];
};

describe('Verification', () => {
  it('finds nothing in a capture that matches its budget and whose checks found nothing', () => {
    const check = CapturedCheckSchema.make({
      name: 'library/home.390',
      problems: [],
    });

    assert.deepStrictEqual(
      verificationProblems([HOME, VIEWER, check], BUDGET, {
        bundle: true,
        timings: true,
      }),
      [],
    );
  });

  it('reports what every page check found under the page and width it found it at', () => {
    const check = CapturedCheckSchema.make({
      name: 'library/home.768',
      problems: ['screenshot: 12 pixels are different', 'axe region (moderate): All page content should be contained by landmarks at main'],
    });

    assert.deepStrictEqual(
      verificationProblems([HOME, VIEWER, check], BUDGET, {
        bundle: true,
        timings: false,
      }),
      ['library/home.768: screenshot: 12 pixels are different', 'library/home.768: axe region (moderate): All page content should be contained by landmarks at main'],
    );
  });

  it('holds the bundle and the layout shifts to the budget whatever the timings', () => {
    const heavier = CapturedLoadSchema.make({
      ...HOME,
      assets: [
        {
          bytes: 4000,
          gzipBytes: 1500,
          path: '/assets/hydrate.js',
        },
        {
          bytes: 1000,
          gzipBytes: 400,
          path: '/assets/studio-ZyXw9876.css',
        },
      ],
      vitals: {
        ...VITALS,
        cls: 0.2,
        lcp: 900,
      },
    });

    assert.deepStrictEqual(
      verificationProblems([heavier, VIEWER], BUDGET, {
        bundle: true,
        timings: false,
      }),
      ['scripts (gzipped bytes): 1500, over the budget of 1000', 'stylesheets (gzipped bytes): 400, over the budget of 300', 'library/home cls: 0.2, over the budget of 0.01'],
    );
  });

  it('holds the paints, first bytes and interactions to the budget only with the timings', () => {
    const slower = capturedWith(
      Struct.assign(VITALS, {
        lcp: 400,
        ttfb: 90,
      }),
      120,
    );

    assert.deepStrictEqual(
      verificationProblems(slower, BUDGET, {
        bundle: true,
        timings: false,
      }),
      [],
    );
    assert.deepStrictEqual(
      verificationProblems(slower, BUDGET, {
        bundle: true,
        timings: true,
      }),
      ['library/home lcp: 400, over the budget of 180', 'library/home ttfb: 90, over the budget of 40', 'library/viewer inp: 120, over the budget of 48'],
    );
  });

  it('reports every budgeted load and interaction the capture did not reach', () => {
    assert.deepStrictEqual(
      verificationProblems([], BUDGET, {
        bundle: true,
        timings: false,
      }),
      ['library/home: not captured', 'library/viewer: not captured'],
    );
  });

  it('leaves the bundle totals out when it is told they are not comparable', () => {
    const heavier = CapturedLoadSchema.make({
      ...HOME,
      assets: [
        {
          bytes: 4000,
          gzipBytes: 1500,
          path: '/assets/hydrate.js',
        },
      ],
    });

    assert.deepStrictEqual(
      verificationProblems([heavier, VIEWER], BUDGET, {
        bundle: false,
        timings: false,
      }),
      [],
    );
  });

  it('sums up what the capture measured beside the budget', () => {
    assert.deepStrictEqual(measuredSummary(capturedWith(VITALS, 56), BUDGET), [
      'scripts 1000 B gzipped (budget 1000)',
      'stylesheets 300 B gzipped (budget 300)',
      '/assets/hydrate.js: 1000 B gzipped',
      '/assets/studio-ZyXw9876.css: 300 B gzipped',
      'library/home: lcp 180 ms, cls 0.01, ttfb 40 ms',
      'library/viewer: inp 56 ms',
    ]);
  });
});
