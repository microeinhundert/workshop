import { assert, describe, it } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { assetPaths, buildHash, decodeObservedPerformance, interactionToNextPaint, loadVitals, medianVitals, type ObservedPerformance } from '#src/features/capture/model/observed-performance.ts';

/**
 * Origin of the Site in the observed entries.
 */
const ORIGIN = 'http://localhost:5173';

/**
 * Everything a page observed, as `readPerformance` returns it from the page, with the fields of each entry the
 * capture does not read.
 */
const OBSERVED_JSON = {
  marks: [
    {
      detail: {
        duration: 0,
        entryType: 'paint',
        name: 'first-paint',
        startTime: 90,
      },
    },
    {
      detail: {
        duration: 0,
        entryType: 'paint',
        name: 'first-contentful-paint',
        startTime: 100,
      },
    },
    {
      detail: {
        duration: 0,
        entryType: 'largest-contentful-paint',
        name: '',
        size: 400,
        startTime: 100,
      },
    },
    {
      detail: {
        duration: 0,
        entryType: 'largest-contentful-paint',
        name: '',
        size: 9000,
        startTime: 250,
      },
    },
    {
      detail: {
        duration: 80,
        entryType: 'longtask',
        name: 'self',
        startTime: 40,
      },
    },
    {
      detail: {
        duration: 120,
        entryType: 'longtask',
        name: 'self',
        startTime: 150,
      },
    },
    {
      detail: {
        duration: 30,
        entryType: 'longtask',
        name: 'self',
        startTime: 400,
      },
    },
    {
      detail: {
        duration: 0,
        entryType: 'layout-shift',
        hadRecentInput: false,
        name: '',
        startTime: 200,
        value: 0.05,
      },
    },
    {
      detail: {
        duration: 0,
        entryType: 'layout-shift',
        hadRecentInput: false,
        name: '',
        startTime: 900,
        value: 0.03,
      },
    },
    {
      detail: {
        duration: 0,
        entryType: 'layout-shift',
        hadRecentInput: true,
        name: '',
        startTime: 1500,
        value: 0.5,
      },
    },
    {
      detail: {
        duration: 0,
        entryType: 'layout-shift',
        hadRecentInput: false,
        name: '',
        startTime: 3000,
        value: 0.07,
      },
    },
    {
      detail: {
        duration: 56,
        entryType: 'event',
        interactionId: 0,
        name: 'pointermove',
        startTime: 1990,
      },
    },
    {
      detail: {
        duration: 32,
        entryType: 'event',
        interactionId: 7,
        name: 'pointerdown',
        startTime: 1000,
      },
    },
    {
      detail: {
        duration: 48,
        entryType: 'event',
        interactionId: 8,
        name: 'pointerup',
        startTime: 2000,
      },
    },
  ],
  navigation: [
    {
      name: `${ORIGIN}/library`,
      responseStart: 35.4,
    },
  ],
  resources: [
    {
      name: `${ORIGIN}/assets/shared-D8CKAVSu.js?v=1`,
    },
    {
      name: `${ORIGIN}/assets/studio-ZyXw9876.css`,
    },
    {
      name: `${ORIGIN}/assets/shared-D8CKAVSu.js`,
    },
    {
      name: `${ORIGIN}/image/draft/request`,
    },
    {
      name: 'https://fonts.example/font.css',
    },
    {
      name: `${ORIGIN}/assets/shared-D8CKAVSu.js?v=2`,
    },
  ],
};

/**
 * Decodes what the page observed.
 */
const decodedObserved = decodeObservedPerformance(OBSERVED_JSON);

/**
 * A page that observed nothing yet.
 */
const NOTHING: ObservedPerformance = {
  marks: [],
  navigation: [],
  resources: [],
};

describe('Observed performance', () => {
  it.effect('computes the Web Vitals of a load from its entries', () => {
    return Effect.gen(function* () {
      const observed = yield* decodedObserved;

      assert.deepStrictEqual(loadVitals(observed), {
        // The first two shifts share a window (0.08); the input's shift does not count.
        cls: 0.08,
        fcp: 100,
        lcp: 250,
        // Only the long task after the first contentful paint blocks: 120 - 50.
        tbt: 70,
        ttfb: 35.4,
      });
    });
  });

  it('reads nothing as zero', () => {
    assert.deepStrictEqual(loadVitals(NOTHING), {
      cls: 0,
      fcp: 0,
      lcp: 0,
      tbt: 0,
      ttfb: 0,
    });
  });

  it.effect('measures the interactions after a moment by their longest event', () => {
    return Effect.gen(function* () {
      const observed = yield* decodedObserved;

      assert.strictEqual(interactionToNextPaint(observed, 0), 48);
      assert.strictEqual(interactionToNextPaint(observed, 1500), 48);
      assert.strictEqual(interactionToNextPaint(observed, 2500), 0);
    });
  });

  it.effect("lists the Site's scripts and stylesheets once each, without their query, in order", () => {
    return Effect.gen(function* () {
      const observed = yield* decodedObserved;

      assert.deepStrictEqual(assetPaths(observed, ORIGIN), ['/assets/shared-D8CKAVSu.js', '/assets/studio-ZyXw9876.css']);
    });
  });

  it.effect("reads the build hash from the v parameter of the Site's entry script, wherever it stands in the query", () => {
    return Effect.gen(function* () {
      const observed = yield* decodedObserved;

      assert.deepStrictEqual(buildHash(observed, ORIGIN), Option.none());
      assert.deepStrictEqual(
        buildHash(
          {
            ...observed,
            resources: [
              ...observed.resources,
              {
                name: `${ORIGIN}/assets/hydrate.js?lang=de&v=AbCd1234#top`,
              },
            ],
          },
          ORIGIN,
        ),
        Option.some('AbCd1234'),
      );
    });
  });

  it.effect('takes the median of each vital, rounded', () => {
    return Effect.gen(function* () {
      const observed = yield* decodedObserved;

      const vitals = loadVitals(observed);

      assert.deepStrictEqual(
        medianVitals([
          vitals,
          {
            ...vitals,
            cls: 0.1234,
            lcp: 300.6,
          },
          {
            ...vitals,
            lcp: 200,
          },
        ]),
        {
          cls: 0.08,
          fcp: 100,
          lcp: 250,
          tbt: 70,
          ttfb: 35,
        },
      );
    });
  });
});
