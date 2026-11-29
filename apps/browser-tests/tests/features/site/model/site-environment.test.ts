import { assert, describe, it } from '@effect/vitest';

import { siteEnvironment } from '#src/features/site/model/site-environment.ts';

/**
 * A stand-in origin; the environment only passes it on.
 */
const STAND_IN = 'http://127.0.0.1:5300';

describe('The Site environment', () => {
  it('turns the Effect UI DevTools on when the dev server is for a person', () => {
    assert.strictEqual(siteEnvironment(STAND_IN, true).STUDIO_DEVTOOLS, 'true');
  });

  it('keeps the Effect UI DevTools off for a dev server that is measured', () => {
    assert.strictEqual(siteEnvironment(STAND_IN, false).STUDIO_DEVTOOLS, 'false');
  });
});
