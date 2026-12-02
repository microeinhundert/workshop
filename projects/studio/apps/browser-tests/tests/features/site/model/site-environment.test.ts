import { assert, describe, it } from '@effect/vitest';
import { DateTime, Option } from 'effect';

import { CACHE_FOLDER_VARIABLE, FIXED_CLOCK_START, siteEnvironment, type SiteEnvironmentOptions } from '#src/features/site/model/site-environment.ts';

/**
 * A stand-in origin; the environment only passes it on.
 */
const STAND_IN = 'http://127.0.0.1:5300';

/**
 * A run's own state folder; the environment only passes it on.
 */
const STATE_FOLDER = '/tmp/studio-site-state-1';

/**
 * A run's own dependency cache; the environment only passes it on.
 */
const CACHE_FOLDER = '/tmp/studio-site-cache-1';

/**
 * The environment of a dev server that a run measures: no DevTools and the fixed clock.
 */
const MEASURED: SiteEnvironmentOptions = {
  cacheFolder: CACHE_FOLDER,
  devTools: false,
  fixedClock: true,
  standInOrigin: STAND_IN,
  stateFolder: STATE_FOLDER,
};

/**
 * The environment of a dev server for a person (`serve`): the DevTools and the real clock.
 */
const FOR_A_PERSON: SiteEnvironmentOptions = {
  cacheFolder: CACHE_FOLDER,
  devTools: true,
  fixedClock: false,
  standInOrigin: STAND_IN,
  stateFolder: STATE_FOLDER,
};

describe('The Site environment', () => {
  it('turns the Effect UI DevTools on when the dev server is for a person', () => {
    assert.strictEqual(siteEnvironment(FOR_A_PERSON).STUDIO_DEVTOOLS, 'true');
  });

  it('keeps the Effect UI DevTools off for a dev server that is measured', () => {
    assert.strictEqual(siteEnvironment(MEASURED).STUDIO_DEVTOOLS, 'false');
  });

  it("starts the Site's clock at the fixed instant for a dev server that is measured", () => {
    assert.strictEqual(siteEnvironment(MEASURED).STUDIO_CLOCK_START, FIXED_CLOCK_START);
  });

  it("leaves the Site's clock start unset when the dev server is for a person", () => {
    assert.isUndefined(siteEnvironment(FOR_A_PERSON).STUDIO_CLOCK_START);
  });

  it('keeps the local storage of the dev server in the state folder it is given', () => {
    assert.strictEqual(siteEnvironment(MEASURED).STUDIO_STATE_FOLDER, STATE_FOLDER);
  });

  it("keeps the dev server's optimized dependencies in the cache folder it is given", () => {
    assert.strictEqual(siteEnvironment(MEASURED)[CACHE_FOLDER_VARIABLE], CACHE_FOLDER);
  });

  it('identifies the dev server to Wikimedia, which turns the Commons provider on', () => {
    assert.isTrue(siteEnvironment(MEASURED).WIKIMEDIA_USER_AGENT.length > 0);
  });

  it('fixes the clock at an ISO 8601 instant', () => {
    assert.strictEqual(Option.getOrUndefined(Option.map(DateTime.make(FIXED_CLOCK_START), DateTime.formatIso)), FIXED_CLOCK_START);
  });
});
