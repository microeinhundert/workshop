import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { CapturedCheckSchema, CapturedVisitSchema } from '#src/features/capture/model/captured-page.ts';
import { verificationProblems } from '#src/features/capture/model/verification.ts';

/**
 * A visit of the home page.
 */
const HOME = CapturedVisitSchema.make({
  build: Option.none(),
  name: 'library/home',
});

describe('Verification', () => {
  it('finds nothing in a capture whose checks found nothing', () => {
    const check = CapturedCheckSchema.make({
      name: 'library/home.390',
      problems: [],
    });

    assert.deepStrictEqual(verificationProblems([HOME, check]), []);
  });

  it('reports what every page check found under the page and width it found it at', () => {
    const check = CapturedCheckSchema.make({
      name: 'library/home.768',
      problems: ['screenshot: 12 pixels are different', 'axe region (moderate): All page content should be contained by landmarks at main'],
    });

    assert.deepStrictEqual(verificationProblems([HOME, check]), ['library/home.768: screenshot: 12 pixels are different', 'library/home.768: axe region (moderate): All page content should be contained by landmarks at main']);
  });
});
